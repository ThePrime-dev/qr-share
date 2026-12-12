const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const FileMeta = require("../models/FileMeta");
const { authenticate, requireApproved } = require("../middleware/auth");
const { handleUpload, UPLOAD_DIR } = require("../middleware/upload");

const router = express.Router();

const FILE_LIFETIME_MS = 10 * 60 * 1000; // files live 10 minutes
const SESSION_LIMIT_MB = Number(process.env.SESSION_LIMIT_MB) || 500;

// Download tickets live in memory for 60 seconds
const tickets = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [ticket, entry] of tickets) {
    if (entry.expires < now) tickets.delete(ticket);
  }
}, 60 * 1000).unref();

// Fix non-English file names and remove risky characters
function cleanName(name) {
  const fixed = Buffer.from(name, "latin1").toString("utf8");
  return path.basename(fixed).replace(/[\r\n"]/g, "").slice(0, 200) || "file";
}

// Only send safe info to the frontend (never storedName)
function toPublic(f) {
  return {
    id: f._id,
    name: f.originalName,
    size: f.size,
    mimeType: f.mimeType,
    from: f.from,
    createdAt: f.createdAt,
    expiresAt: f.expiresAt,
  };
}

// 1. UPLOAD (host or approved guest)
// Order matters: check who you are BEFORE accepting the file.
router.post(
  "/sessions/:token/files",
  authenticate,
  requireApproved,
  handleUpload,
  async (req, res) => {
    const uploaded = req.files || [];
    if (uploaded.length === 0) {
      return res.status(400).json({ error: "No files received" });
    }

    // Check the total size limit for this session
    const newBytes = uploaded.reduce((sum, f) => sum + f.size, 0);
    const agg = await FileMeta.aggregate([
      { $match: { sessionToken: req.params.token } },
      { $group: { _id: null, total: { $sum: "$size" } } },
    ]);
    const used = agg.length ? agg[0].total : 0;

    if (used + newBytes > SESSION_LIMIT_MB * 1024 * 1024) {
      // too much: throw away what was just saved
      await Promise.all(
        uploaded.map((f) => fs.promises.unlink(f.path).catch(() => {}))
      );
      return res
        .status(413)
        .json({ error: `Session limit reached (${SESSION_LIMIT_MB} MB total)` });
    }

    const expiresAt = new Date(Date.now() + FILE_LIFETIME_MS);

    const docs = await FileMeta.insertMany(
      uploaded.map((f) => ({
        sessionToken: req.params.token,
        originalName: cleanName(f.originalname),
        storedName: f.filename,
        size: f.size,
        mimeType: f.mimetype,
        from: req.role, // "host" or "guest"
        expiresAt,
      }))
    );

        const publicFiles = docs.map(toPublic);

    // Tell everyone in this session's room that new files arrived
    req.app
      .get("io")
      .to(`session:${req.params.token}`)
      .emit("file:new", { files: publicFiles });

    res.status(201).json({ files: publicFiles });
  }
);

// 2. LIST files of this session
router.get(
  "/sessions/:token/files",
  authenticate,
  requireApproved,
  async (req, res) => {
    const files = await FileMeta.find({
      sessionToken: req.params.token,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    res.json({ files: files.map(toPublic) });
  }
);

// 3. Ask for a DOWNLOAD TICKET (needs keys)
router.post(
  "/sessions/:token/files/:id/ticket",
  authenticate,
  requireApproved,
  async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: "File not found" });
    }

    const file = await FileMeta.findOne({
      _id: req.params.id,
      sessionToken: req.params.token,
      expiresAt: { $gt: new Date() },
    });

    if (!file) return res.status(404).json({ error: "File not found" });

    const ticket = crypto.randomBytes(24).toString("hex");
    tickets.set(ticket, { fileId: file._id.toString(), expires: Date.now() + 60 * 1000 });

    res.json({ url: `/api/download/${ticket}` });
  }
);

// 4. DOWNLOAD with a ticket (a plain link works, no headers needed)
router.get("/download/:ticket", async (req, res) => {
  const entry = tickets.get(req.params.ticket);
  if (!entry || entry.expires < Date.now()) {
    return res.status(404).json({ error: "Download link expired" });
  }

  const file = await FileMeta.findById(entry.fileId);
  if (!file || file.expiresAt < new Date()) {
    return res.status(404).json({ error: "File not found" });
  }

  const filePath = path.join(UPLOAD_DIR, file.storedName);

  // res.download sends it as an attachment with the original name
  res.download(filePath, file.originalName, (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ error: "File not found" });
    }
  });
});

// 5. REMOVE a file (only the person who uploaded it can do this)
router.delete(
  "/sessions/:token/files/:id",
  authenticate,
  requireApproved,
  async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: "File not found" });
    }

    const file = await FileMeta.findOne({
      _id: req.params.id,
      sessionToken: req.params.token,
    });

    if (!file) return res.status(404).json({ error: "File not found" });

    // req.role is "host" or "guest". It must match who uploaded the file.
    if (file.from !== req.role) {
      return res
        .status(403)
        .json({ error: "Only the person who sent this file can remove it" });
    }

    // Delete the real file from disk, then its record
    await fs.promises
      .unlink(path.join(UPLOAD_DIR, file.storedName))
      .catch(() => {});
    await FileMeta.deleteOne({ _id: file._id });

    // LIVE: tell both devices to drop it from their lists
    req.app
      .get("io")
      .to(`session:${req.params.token}`)
      .emit("file:removed", { id: file._id.toString() });

    res.json({ ok: true });
  }
);

module.exports = router;