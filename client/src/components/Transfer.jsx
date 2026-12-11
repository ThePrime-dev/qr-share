import { useState, useEffect, useCallback, useRef } from "react";
import {
  listFiles,
  uploadFile,
  getDownloadUrl,
  deleteFile,
} from "../api/client";
import useSocket from "../hooks/useSocket";
import FilePicker from "./FilePicker";
import UploadList from "./UploadList";
import FileList from "./FileList";

const MAX_FILES = 20; // per selection
const MAX_FILE_MB = 100; // keep the same as MAX_FILE_MB in the server's .env

// Add new files to the list without duplicates, newest first
function mergeFiles(current, incoming) {
  const known = new Set(current.map((f) => f.id));
  const fresh = incoming.filter((f) => !known.has(f.id));
  return [...fresh, ...current].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
  );
}

// Props: token (session), role ("host" or "guest"), secret (hostKey or deviceKey)
export default function Transfer({ token, role, secret }) {
  const [files, setFiles] = useState([]);     // files stored on the server
  const [uploads, setUploads] = useState([]); // files waiting, uploading or failed
  const [error, setError] = useState("");

  // Refs remember things between renders without redrawing the screen
  const queueRef = useRef(Promise.resolve()); // uploads run one after another
  const cancelsRef = useRef({});              // upload id -> function that stops it
  const cancelledRef = useRef(new Set());     // ids the user cancelled

  // Ask the server for the current list
  const refresh = useCallback(async () => {
    try {
      const data = await listFiles(token, role, secret);
      setFiles(data.files);
    } catch {
      /* ignore, the next refresh will try again */
    }
  }, [token, role, secret]);

  // Load the list when the screen opens, then refresh every 30 seconds
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [refresh]);

  // Live events from the other device
  useSocket(
    {
      token,
      hostKey: role === "host" ? secret : undefined,
      deviceKey: role === "guest" ? secret : undefined,
    },
    {
      "file:new": (data) => setFiles((prev) => mergeFiles(prev, data.files)),
      "file:removed": (data) =>
        setFiles((prev) => prev.filter((f) => f.id !== data.id)),
    }
  );

  // ---------- uploading ----------

  function updateUpload(id, changes) {
    setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...changes } : u)));
  }

  function removeUpload(id) {
    setUploads((prev) => prev.filter((u) => u.id !== id));
  }

  // Upload one file. This never throws, so the queue keeps going.
  async function uploadOne(item) {
    if (cancelledRef.current.has(item.id)) return; // cancelled while waiting

    updateUpload(item.id, { status: "uploading", progress: 0, error: "" });

    const { promise, cancel } = uploadFile(token, role, secret, item.file, (p) =>
      updateUpload(item.id, { progress: p })
    );
    cancelsRef.current[item.id] = cancel;

    try {
      const data = await promise;
      setFiles((prev) => mergeFiles(prev, data.files));
      removeUpload(item.id);
    } catch (err) {
      if (!cancelledRef.current.has(item.id)) {
        updateUpload(item.id, { status: "failed", error: err.message });
      }
    } finally {
      delete cancelsRef.current[item.id];
    }
  }

  // Put a file at the end of the line
  function enqueue(item) {
    queueRef.current = queueRef.current.then(() => uploadOne(item));
  }

  function handleFiles(chosen) {
    if (chosen.length === 0) return;

    if (chosen.length > MAX_FILES) {
      setError(`Please choose up to ${MAX_FILES} files at a time.`);
      return;
    }

    const tooBig = chosen.filter((f) => f.size > MAX_FILE_MB * 1024 * 1024);
    if (tooBig.length > 0) {
      setError(
        `Too large (max ${MAX_FILE_MB} MB): ${tooBig.map((f) => f.name).join(", ")}`
      );
      return;
    }

    setError("");

    const items = chosen.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      name: file.name,
      size: file.size,
      progress: 0,
      status: "waiting",
      error: "",
    }));

    setUploads((prev) => [...prev, ...items]);
    items.forEach(enqueue);
  }

  function cancelUpload(id) {
    cancelledRef.current.add(id);
    cancelsRef.current[id]?.(); // stops it if it is uploading right now
    removeUpload(id);
  }

  function retryUpload(item) {
    cancelledRef.current.delete(item.id);
    updateUpload(item.id, { status: "waiting", progress: 0, error: "" });
    enqueue(item);
  }

  // ---------- downloading and removing ----------

  async function handleDownload(file) {
    try {
      const { url } = await getDownloadUrl(token, file.id, role, secret);

      // Click a hidden link to start the download without leaving the page
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err.message);
      refresh(); // the file may have expired or been removed
    }
  }

  async function handleRemove(file) {
    if (!window.confirm(`Remove "${file.name}" from both devices?`)) return;
    try {
      await deleteFile(token, file.id, role, secret);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
    } catch (err) {
      setError(err.message);
      refresh();
    }
  }

  return (
    <div className="transfer">
      <FilePicker onFiles={handleFiles} />

      <UploadList uploads={uploads} onRetry={retryUpload} onCancel={cancelUpload} />

      {error && <p className="error">{error}</p>}

      <h2 className="section-title">Files</h2>
      <FileList
        files={files}
        role={role}
        onDownload={handleDownload}
        onRemove={handleRemove}
      />
      <p className="muted small">Files are deleted automatically after 10 minutes.</p>
    </div>
  );
}