require("dotenv").config();

const express = require("express");
const connectDB = require("./config/db");
const { startCleanup } = require("./utils/cleanup");

const app = express();
app.use(express.json());

app.get("/hello", (req, res) => {
  res.send("Hello from my first server!");
});

app.use("/api/sessions", require("./routes/sessions"));
app.use("/api", require("./routes/files"));

const PORT = process.env.PORT || 3000;
connectDB().then(() => {
  startCleanup();
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
});