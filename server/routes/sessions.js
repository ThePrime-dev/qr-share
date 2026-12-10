const express = require("express");
const crypto = require("crypto");
const Session = require("../models/Session");
const { authenticate, requireRole } = require("../middleware/auth");

const router = express.Router(); // a mini app just for session routes

const randomKey = () => crypto.randomBytes(24).toString("hex");

// 1. PC creates a session. Gets the token (for the QR) AND the secret hostKey.
router.post("/", async (req, res) => {
  const token = randomKey();
  const hostKey = randomKey();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // QR lives 5 min

  const session = await Session.create({ token, hostKey, expiresAt });

  res.status(201).json({
    token: session.token,
    hostKey, // shown only once, only to the PC
    status: session.status,
    expiresAt: session.expiresAt,
  });
});

// 2. Anyone with the token can check the public status (the phone uses this to wait)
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

// 3. Phone claims the QR (only one phone can win)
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

  // The phone keeps this deviceKey. It works only after the PC approves.
  res.json({
    message: "Waiting for PC to approve",
    status: session.status,
    deviceKey,
  });
});

// 4. PC approves (host only)
router.post("/:token/approve", authenticate, requireRole("host"), async (req, res) => {
  const session = await Session.findOneAndUpdate(
    { token: req.params.token, status: "pending" },
    { status: "approved", expiresAt: new Date(Date.now() + 30 * 60 * 1000) }, // 30 min session
    { new: true }
  );

  if (!session) {
    return res.status(409).json({ error: "No device is waiting for approval" });
  }

  res.json({ status: session.status, deviceName: session.deviceName });
});

// 5. PC denies (host only)
router.post("/:token/deny", authenticate, requireRole("host"), async (req, res) => {
  const session = await Session.findOneAndUpdate(
    { token: req.params.token, status: "pending" },
    { status: "denied", expiresAt: new Date(Date.now() + 60 * 1000) }, // cleaned up in 1 min
    { new: true }
  );

  if (!session) {
    return res.status(409).json({ error: "No device is waiting for approval" });
  }

  res.json({ status: session.status });
});

// 6. Test route: "who am I?" Works for approved host or approved guest.
router.get("/:token/me", authenticate, (req, res) => {
  res.json({ role: req.role, status: req.sessionDoc.status });
});

module.exports = router;