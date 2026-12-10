const crypto = require("crypto");
const Session = require("../models/Session");

// Compares two secrets safely (not fooled by timing tricks)
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

// Guard 1: who are you? Sets req.role to "host" or "guest"
async function authenticate(req, res, next) {
  const session = await Session.findOne({
    token: req.params.token,
    expiresAt: { $gt: new Date() },
  }).select("+hostKey +deviceKey"); // + means "include the hidden secrets"

  if (!session) {
    return res.status(404).json({ error: "Session not found or expired" });
  }

  const hostKey = req.get("x-host-key");
  const deviceKey = req.get("x-device-key");

  if (safeEqual(hostKey, session.hostKey)) {
    req.role = "host";
  } else if (safeEqual(deviceKey, session.deviceKey) && session.status === "approved") {
    // a guest key only works AFTER the PC approved
    req.role = "guest";
  } else {
    return res.status(401).json({ error: "Not allowed" });
  }

  req.sessionDoc = session;
  next(); // let the request continue to the route
}

// Guard 2: are you the right kind of person for this route?
function requireRole(role) {
  return (req, res, next) => {
    if (req.role !== role) {
      return res.status(403).json({ error: `Only the ${role} can do this` });
    }
    next();
  };
}

// Guard 3: the session must be approved before any file action
function requireApproved(req, res, next) {
  if (req.sessionDoc.status !== "approved") {
    return res.status(409).json({ error: "Session is not approved yet" });
  }
  next();
}

module.exports = { authenticate, requireRole, requireApproved, safeEqual };