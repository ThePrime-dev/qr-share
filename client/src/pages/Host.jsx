import Transfer from "../components/Transfer";
import { useState, useEffect, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  createSession,
  getSession,
  approveSession,
  denySession,
  endSession,
} from "../api/client";
import { saveItem, loadItem, removeItem } from "../utils/storage";
import useSocket from "../hooks/useSocket";

const QR_LIFETIME_SECONDS = 5 * 60; // same as the server's 5 minutes

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function Host() {
  const [session, setSession] = useState(null); // { token, hostKey, ... }
  // creating | waiting | pending | approved | expired | ended | error
  const [status, setStatus] = useState("creating");
  const [deviceName, setDeviceName] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Ask the server for a new session (and so a new QR code)
  const startSession = useCallback(async () => {
  try {
    // 1. Did this tab already have a session before a refresh? Continue it.
    const saved = loadItem("host");
    if (saved) {
      try {
        const s = await getSession(saved.token);
        if (["waiting", "pending", "approved"].includes(s.status)) {
          setSession({ token: saved.token, hostKey: saved.hostKey });
          setDeviceName(s.deviceName || "");
          setDeadline(saved.deadline);
          setSecondsLeft(
            Math.max(0, Math.ceil((saved.deadline - Date.now()) / 1000))
          );
          setStatus(s.status);
          return;
        }
      } catch {
        /* that session is gone, so we make a new one below */
      }
      removeItem("host");
    }

    // 2. Otherwise create a brand new session
    const s = await createSession();
    const newDeadline = Date.now() + QR_LIFETIME_SECONDS * 1000;
    saveItem("host", { token: s.token, hostKey: s.hostKey, deadline: newDeadline });
    setSession(s);
    setDeviceName("");
    setDeadline(newDeadline);
    setSecondsLeft(QR_LIFETIME_SECONDS);
    setStatus("waiting");
  } catch (err) {
    setError(err.message);
    setStatus("error");
  }
}, []);

  // When the page opens, create the first session
  useEffect(() => {
    startSession();
  }, [startSession]);

  // Countdown, only while we wait for someone to scan
  useEffect(() => {
    if (status !== "waiting") return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setStatus("expired");
    }, 1000);
    return () => clearInterval(id);
  }, [status, deadline]);

  // Live events from the server
  useSocket(
    { token: session?.token, hostKey: session?.hostKey },
    {
      "device:pending": (data) => {
        setDeviceName(data.deviceName);
        setStatus("pending");
      },
      "session:ended": (data) => {
        // ignore it if WE ended the session ourselves
        if (data.by !== "host") setStatus("ended");
      },
    }
  );

  function newQR(message = "") {
    removeItem("host");
    setNotice(message);
    setError("");
    setStatus("creating");
    startSession();
  }

  async function handleApprove() {
    try {
      await approveSession(session.token, session.hostKey);
      setStatus("approved");
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeny() {
    try {
      await denySession(session.token, session.hostKey);
    } catch (err) {
      setError(err.message);
      return;
    }
    newQR("Request denied. Here is a fresh QR code.");
  }

  async function handleDisconnect() {
    try {
      await endSession(session.token, "host", session.hostKey);
    } catch {
      // if it fails, the session expires by itself anyway
    }
    newQR("Disconnected. Here is a fresh QR code.");
  }

  // The link that the QR code contains
  const joinUrl = session ? `${window.location.origin}/join/${session.token}` : "";

  return (
    <main className="page">
      <div className={`card ${status === "approved" ? "card-wide" : ""}`}>
        <h1>QR Share</h1>
        <p className="muted">
          Send files between your phone and this computer. No login, no app.
        </p>

        {notice && <p className="notice">{notice}</p>}
        {error && <p className="error">{error}</p>}

        {status === "creating" && <p className="muted">Creating your QR code…</p>}

        {status === "waiting" && (
          <>
            <div className="qr-box">
              <QRCodeSVG value={joinUrl} size={220} level="M" />
            </div>
            <p>
              <strong>Scan with your phone camera</strong>
            </p>
            <p className="muted">Expires in {formatTime(secondsLeft)}</p>
            <p className="muted small">For testing, open this link in another tab:</p>
            <a className="small-link" href={joinUrl} target="_blank" rel="noreferrer">
              {joinUrl}
            </a>
          </>
        )}

        {status === "pending" && (
          <>
            <div className="device-card">
              <strong>{deviceName}</strong> wants to connect
            </div>
            <p className="muted">Only allow devices you recognise.</p>
            <div className="btn-row">
              <button className="btn" onClick={handleApprove}>
                Allow
              </button>
              <button className="btn btn-secondary" onClick={handleDeny}>
                Deny
              </button>
            </div>
          </>
        )}

        {status === "approved" && (
  <>
    <div className="device-card">
      <span className="dot" /> Connected to <strong>{deviceName}</strong>
    </div>
    <Transfer token={session.token} role="host" secret={session.hostKey} />
    <button className="btn btn-danger" onClick={handleDisconnect}>
      Disconnect
    </button>
  </>
)}

        {status === "expired" && (
          <>
            <p className="muted">This QR code expired.</p>
            <button className="btn" onClick={() => newQR()}>
              Generate new QR
            </button>
          </>
        )}

        {status === "ended" && (
          <>
            <p className="muted">The other device disconnected.</p>
            <button className="btn" onClick={() => newQR()}>
              Generate new QR
            </button>
          </>
        )}

        {status === "error" && (
          <button className="btn" onClick={() => newQR()}>
            Try again
          </button>
        )}
      </div>
    </main>
  );
}