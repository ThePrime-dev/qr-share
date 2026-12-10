require("dotenv").config();

const http = require("http");
const express = require("express");
const connectDB = require("./config/db");
const { startCleanup } = require("./utils/cleanup");
const { setupSockets } = require("./sockets");

const app = express();
app.use(express.json());

// Socket.io needs a plain HTTP server that Express sits inside
const server = http.createServer(app);
const io = setupSockets(server);
app.set("io", io); // so routes can do req.app.get("io")

app.get("/hello", (req, res) => {
  res.send("Hello from my first server!");
});

app.use("/api/sessions", require("./routes/sessions"));
app.use("/api", require("./routes/files"));

const PORT = process.env.PORT || 3000;
connectDB().then(() => {
  startCleanup();
  server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
});