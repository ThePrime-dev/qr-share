const fs = require("fs");
const path = require("path");
const FileMeta = require("../models/FileMeta");
const Session = require("../models/Session");
const { UPLOAD_DIR } = require("../middleware/upload");

// Delete the real files from disk, then their database records
async function removeFiles(files) {
  if (!files.length) return;
  await Promise.all(
    files.map((f) =>
      fs.promises.unlink(path.join(UPLOAD_DIR, f.storedName)).catch(() => {})
    )
  );
  await FileMeta.deleteMany({ _id: { $in: files.map((f) => f._id) } });
}

async function runCleanup() {
  try {
    // 1. Files past their own expiry time
    const expired = await FileMeta.find({ expiresAt: { $lte: new Date() } });
    if (expired.length) await removeFiles(expired);

    // 2. Files whose session no longer exists or has expired
    const tokens = await FileMeta.distinct("sessionToken");
    if (tokens.length) {
      const alive = await Session.distinct("token", {
        token: { $in: tokens },
        expiresAt: { $gt: new Date() },
      });
      const dead = tokens.filter((t) => !alive.includes(t));
      if (dead.length) {
        const orphans = await FileMeta.find({ sessionToken: { $in: dead } });
        await removeFiles(orphans);
      }
    }
  } catch (err) {
    console.error("Cleanup error:", err.message);
  }
}

// Run once now, then every minute
function startCleanup() {
  runCleanup();
  setInterval(runCleanup, 60 * 1000);
}

module.exports = { startCleanup, removeFiles };