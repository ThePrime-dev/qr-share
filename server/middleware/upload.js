const multer = require("multer");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

// Real files are saved in server/uploads
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true }); // create folder if missing

const MAX_FILE_MB = Number(process.env.MAX_FILE_MB) || 100;

// Save to disk (not memory) so big files don't eat RAM.
// The name on disk is random, so nobody can guess or overwrite files.
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString("hex")),
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_MB * 1024 * 1024, // per file
    files: 10,                           // max files per request
  },
});

// Wrapper so we can send friendly errors
function handleUpload(req, res, next) {
  upload.array("files", 10)(req, res, (err) => {
    if (!err) return next();

    if (err.code === "LIMIT_FILE_SIZE") {
      return res
        .status(413)
        .json({ error: `File too large (max ${MAX_FILE_MB} MB per file)` });
    }
    if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({ error: "Too many files (max 10 at once)" });
    }
    console.error("Upload error:", err.message);
    res.status(400).json({ error: "Upload failed" });
  });
}

module.exports = { handleUpload, UPLOAD_DIR, MAX_FILE_MB };