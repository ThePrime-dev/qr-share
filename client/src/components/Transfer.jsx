import { useState, useEffect, useCallback } from "react";
import { listFiles, uploadFiles, getDownloadUrl } from "../api/client";
import useSocket from "../hooks/useSocket";
import FilePicker from "./FilePicker";
import FileList from "./FileList";

const MAX_FILES = 10;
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
  const [files, setFiles] = useState([]);
  const [progress, setProgress] = useState(null); // null = idle, else 0 to 100
  const [error, setError] = useState("");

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
  // (this also removes files that expired on the server)
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [refresh]);

  // Live: the other device uploaded something
  useSocket(
    {
      token,
      hostKey: role === "host" ? secret : undefined,
      deviceKey: role === "guest" ? secret : undefined,
    },
    {
      "file:new": (data) => setFiles((prev) => mergeFiles(prev, data.files)),
    }
  );

  async function handleFiles(chosen) {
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
    setProgress(0);
    try {
      const data = await uploadFiles(token, role, secret, chosen, setProgress);
      setFiles((prev) => mergeFiles(prev, data.files));
    } catch (err) {
      setError(err.message);
    } finally {
      setProgress(null);
    }
  }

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
      refresh(); // the file may have expired
    }
  }

  return (
    <div className="transfer">
      <FilePicker onFiles={handleFiles} disabled={progress !== null} />

      {progress !== null && (
        <div className="progress-wrap">
          <div className="progress-track">
            <div className="progress-bar" style={{ width: `${progress}%` }} />
          </div>
          <span className="progress-text">
            {progress < 100 ? `Uploading… ${progress}%` : "Finishing…"}
          </span>
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <h2 className="section-title">Files</h2>
      <FileList files={files} role={role} onDownload={handleDownload} />
      <p className="muted small">Files are deleted automatically after 10 minutes.</p>
    </div>
  );
}