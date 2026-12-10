const mongoose = require("mongoose");

const fileSchema = new mongoose.Schema(
  {
    sessionToken: { type: String, required: true, index: true },
    originalName: String,   // name shown to the user
    storedName: String,     // random name on disk
    size: Number,           // bytes
    mimeType: String,
    from: { type: String, enum: ["host", "guest"] }, // who sent it
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// NOTE: no TTL index here on purpose. Our cleanup job deletes the
// real file from disk first, then the record.

module.exports = mongoose.model("FileMeta", fileSchema);