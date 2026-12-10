const mongoose = require("mongoose");

const sessionSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true },

    // select: false means normal queries will NOT return these secrets.
    // We only read them when we really need to (in auth.js).
    hostKey: { type: String, required: true, select: false },
    deviceKey: { type: String, select: false },

    status: {
      type: String,
      enum: ["waiting", "pending", "approved", "denied"],
      default: "waiting",
    },
    deviceName: String,
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Session", sessionSchema);