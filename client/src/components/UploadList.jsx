import { formatSize } from "../utils/format";

function statusText(u) {
  if (u.status === "waiting") return "Waiting…";
  if (u.status === "uploading") {
    return u.progress < 100 ? `Uploading ${u.progress}%` : "Saving…";
  }
  return "Failed";
}

export default function UploadList({ uploads, onRetry, onCancel }) {
  if (uploads.length === 0) return null;

  return (
    <ul className="file-list upload-list">
      {uploads.map((u) => (
        <li key={u.id} className="file-item">
          <div className="file-info">
            <span className="file-name">{u.name}</span>
            <span className="muted small">
              {formatSize(u.size)} · {statusText(u)}
            </span>

            {u.status === "uploading" && (
              <div className="progress-track">
                <div className="progress-bar" style={{ width: `${u.progress}%` }} />
              </div>
            )}

            {u.status === "failed" && <span className="error small">{u.error}</span>}
          </div>

          <div className="row-actions">
            {u.status === "failed" && (
              <button className="btn-small" onClick={() => onRetry(u)}>
                Retry
              </button>
            )}
            <button className="btn-small btn-small-secondary" onClick={() => onCancel(u.id)}>
              {u.status === "failed" ? "Dismiss" : "Cancel"}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}