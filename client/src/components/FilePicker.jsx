import { useState } from "react";

export default function FilePicker({ onFiles, disabled }) {
  const [dragging, setDragging] = useState(false);

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    if (!disabled) onFiles(Array.from(e.dataTransfer.files));
  }

  return (
    <label
      className={`dropzone ${dragging ? "dragging" : ""} ${disabled ? "disabled" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <input
        type="file"
        multiple
        hidden
        disabled={disabled}
        onChange={(e) => {
          onFiles(Array.from(e.target.files));
          e.target.value = ""; // lets you pick the same file again later
        }}
      />
      <span className="drop-title">Tap to choose files</span>
      <span className="muted small">or drag and drop them here</span>
    </label>
  );
}