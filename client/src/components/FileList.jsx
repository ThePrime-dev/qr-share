import { formatSize } from "../utils/format";

export default function FileList({ files, role, onDownload, onRemove }) {
  if (files.length === 0) {
    return <p className="muted">No files yet. Send one!</p>;
  }

  return (
    <ul className="file-list">
      {files.map((f) => {
        const mine = f.from === role; // did I send this file?
        return (
          <li key={f.id} className="file-item">
            <div className="file-info">
              <span className="file-name">{f.name}</span>
              <span className="muted small">
                {formatSize(f.size)} · {mine ? "Sent by you" : "Received"}
              </span>
            </div>

            <div className="row-actions">
              {mine ? (
                // The uploader already has the file, so they only get Remove
                <button
                  className="btn-small btn-small-danger"
                  onClick={() => onRemove(f)}
                >
                  Remove
                </button>
              ) : (
                // The receiver gets Download
                <button className="btn-small" onClick={() => onDownload(f)}>
                  Download
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}