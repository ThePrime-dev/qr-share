import { formatSize } from "../utils/format";

export default function FileList({ files, role, onDownload }) {
  if (files.length === 0) {
    return <p className="muted">No files yet. Send one!</p>;
  }

  return (
    <ul className="file-list">
      {files.map((f) => {
        const mine = f.from === role; // did I send this file?
        return (
          // key helps React track each item in a list
          <li key={f.id} className="file-item">
            <div className="file-info">
              <span className="file-name">{f.name}</span>
              <span className="muted small">
                {formatSize(f.size)} · {mine ? "Sent by you" : "Received"}
              </span>
            </div>
            <button
              className={`btn-small ${mine ? "btn-small-secondary" : ""}`}
              onClick={() => onDownload(f)}
            >
              Download
            </button>
          </li>
        );
      })}
    </ul>
  );
}