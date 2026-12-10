const express = require("express");
const crypto = require("crypto");
const Session = require("../models/Session");
const FileMeta = require("../models/FileMeta");
const { authenticate, requireRole } = require("../middleware/auth");
const { removeFiles } = require("../utils/cleanup");

const router = express.Router();

const randomKey = () => crypto.randomBytes(24).toString("hex");
const roomOf = (token) => `session:${token}`;

// 1. PC creates a session
router.post("/", async (req, res) => {
  const token = randomKey();
  const hostKey = randomKey();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const session = await Session.create({ token, hostKey, expiresAt });

  res.status(201).json({
    token: session.token,
    hostKey,
    status: session.status,
    expiresAt: session.expiresAt,
  });
});

// 2. Public status
router.get("/:token", async (req, res) => {
  const session = await Session.findOne({
    token: req.params.token,
    expiresAt: { $gt: new Date() },
  });

  if (!session) {
    return res.status(404).json({ error: "Session not found or expired" });
  }

  res.json({
    status: session.status,
    deviceName: session.deviceName,
    expiresAt: session.expiresAt,
  });
});

// 3. Phone claims the QR
router.post("/:token/join", async (req, res) => {
  const deviceName = (req.body.deviceName || "Unknown device").slice(0, 50);
  const deviceKey = randomKey();

  const session = await Session.findOneAndUpdate(
    {
      token: req.params.token,
      status: "waiting",
      expiresAt: { $gt: new Date() },
    },
    { status: "pending", deviceName, deviceKey },
    { new: true }
  );

  if (!session) {
    return res
      .status(409)
      .json({ error: "QR is invalid, expired or already used" });
  }

  // LIVE: tell the PC someone wants to connect
  req.app
    .get("io")
    .to(roomOf(session.token))
    .emit("device:pending", { deviceName: session.deviceName });

  res.json({
    message: "Waiting for PC to approve",
    status: session.status,
    deviceKey,
  });
});

// 4. PC approves
router.post("/:token/approve", authenticate, requireRole("host"), async (req, res) => {
  const session = await Session.findOneAndUpdate(
    { token: req.params.token, status: "pending" },
    { status: "approved", expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
    { new: true }
  );

  if (!session) {
    return res.status(409).json({ error: "No device is waiting for approval" });
  }

  // LIVE: tell the phone it was approved
  req.app
    .get("io")
    .to(roomOf(session.token))
    .emit("session:approved", { deviceName: session.deviceName });

  res.json({ status: session.status, deviceName: session.deviceName });
});

// 5. PC denies
router.post("/:token/deny", authenticate, requireRole("host"), async (req, res) => {
  const session = await Session.findOneAndUpdate(
    { token: req.params.token, status: "pending" },
    { status: "denied", expiresAt: new Date(Date.now() + 60 * 1000) },
    { new: true }
  );

  if (!session) {
    return res.status(409).json({ error: "No device is waiting for approval" });
  }

  // LIVE: tell the phone it was denied
  req.app.get("io").to(roomOf(session.token)).emit("session:denied");

  res.json({ status: session.status });
});

// 6. Who am I? (test route)
router.get("/:token/me", authenticate, (req, res) => {
  res.json({ role: req.role, status: req.sessionDoc.status });
});

// 7. DISCONNECT: either side ends the session, everything is deleted
router.delete("/:token", authenticate, async (req, res) => {
  const token = req.params.token;

  const files = await FileMeta.find({ sessionToken: token });
  await removeFiles(files);
  await Session.deleteOne({ token });

  const io = req.app.get("io");
  io.to(roomOf(token)).emit("session:ended", { by: req.role });
  io.in(roomOf(token)).disconnectSockets(true); // close their connections

  res.json({ ok: true });
});

module.exports = router;