import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getSession, joinSession, endSession } from "../api/client";
import useSocket from "../hooks/useSocket";
import { detectDevice } from "../utils/device";
import Transfer from "../components/Transfer";

export default function Join() {
  const { token } = useParams(); // the part after /join/ in the URL

  // checking | ready | joining | waiting | approved | denied | ended | invalid
  const [phase, setPhase] = useState("checking");
  const [name, setName] = useState(detectDevice());
  const [deviceKey, setDeviceKey] = useState(null);
  const [error, setError] = useState("");

  // 1. When the page opens, check the QR is still valid
  useEffect(() => {
    getSession(token)
      .then((s) => setPhase(s.status === "waiting" ? "ready" : "invalid"))
      .catch(() => setPhase("invalid"));
  }, [token]);

  // 2. Live events (only connects once we have a deviceKey)
  useSocket(
    { token, deviceKey },
    {
      "session:approved": () => setPhase("approved"),
      "session:denied": () => setPhase("denied"),
      "session:ended": () => setPhase("ended"),
    }
  );

  // 3. Safety net: while waiting, also ask the server every 3 seconds.
  // This covers the tiny chance that the live message arrives
  // before our socket has finished connecting.
  useEffect(() => {
    if (phase !== "waiting") return;
    const id = setInterval(async () => {
      try {
        const s = await getSession(token);
        if (s.status === "approved") setPhase("approved");
        if (s.status === "denied") setPhase("denied");
      } catch {
        setPhase("ended"); // session is gone
      }
    }, 3000);
    return () => clearInterval(id);
  }, [phase, token]);

  async function handleJoin(e) {
    e.preventDefault(); // stop the form from reloading the page
    setPhase("joining");
    setError("");
    try {
      const res = await joinSession(token, name.trim() || detectDevice());
      setDeviceKey(res.deviceKey);
      setPhase("waiting");
    } catch (err) {
      setError(err.message);
      setPhase("invalid");
    }
  }

  async function handleDisconnect() {
    try {
      await endSession(token, "guest", deviceKey);
    } catch {
      // already gone, that is fine
    }
    setPhase("ended");
  }

  return (
    <main className="page">
      <div className={`card ${phase === "approved" ? "card-wide" : ""}`}>
        <h1>QR Share</h1>

        {phase === "checking" && <p className="muted">Checking QR code…</p>}

        {(phase === "ready" || phase === "joining") && (
          <form onSubmit={handleJoin}>
            <p className="muted">Connect this phone to the computer you scanned.</p>
            <label className="label" htmlFor="name">
              Your device name
            </label>
            <input
              id="name"
              className="input"
              value={name}
              maxLength={30}
              onChange={(e) => setName(e.target.value)}
            />
            <button className="btn" type="submit" disabled={phase === "joining"}>
              {phase === "joining" ? "Connecting…" : "Connect to PC"}
            </button>
          </form>
        )}

        {phase === "waiting" && (
          <>
            <div className="device-card">Waiting for the PC to allow you…</div>
            <p className="muted">Look at the computer screen and click Allow.</p>
          </>
        )}

        {phase === "approved" && (
  <>
    <div className="device-card">
      <span className="dot" /> Connected to the PC
    </div>
    <Transfer token={token} role="guest" secret={deviceKey} />
    <button className="btn btn-danger" onClick={handleDisconnect}>
      Disconnect
    </button>
  </>
)}

        {phase === "denied" && (
          <p className="error">The computer denied this connection.</p>
        )}

        {phase === "ended" && (
          <p className="muted">This session has ended. Scan a new QR code to connect again.</p>
        )}

        {phase === "invalid" && (
          <p className="error">
            {error || "This QR code is invalid, expired or already used."}
          </p>
        )}
      </div>
    </main>
  );
}