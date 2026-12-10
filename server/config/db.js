const mongoose = require("mongoose");

// Connects to MongoDB using the address stored in .env
async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1); // stop the server, it's useless without a database
  }
}

module.exports = connectDB;