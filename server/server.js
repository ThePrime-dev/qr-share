require("dotenv").config();

const path = require("path");
const http = require("http");
const express = require("express");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const connectDB = require("./config/db");
const { startCleanup } = require("./utils/cleanup");
const { setupSockets } = require("./sockets");

const app = express();

// Hosts like Render put a proxy in front of your app.
// This tells Express to read the visitor's real IP from it.
app.set("trust proxy", 1);

// Safe browser headers
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "connect-src": ["'self'", "ws:", "wss:"], // allow live Socket.io connections
        "upgrade-insecure-requests": null,        // lets you test over plain http on your Wi-Fi
      },
    },
  })
);

app.use(express.json());

const server = http.createServer(app);
const io = setupSockets(server);
app.set("io", io);

// Basic protection against spam. Generous, because a whole college
// can share one public IP address.
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1500,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

// Render pings this to check the app is alive
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/sessions", require("./routes/sessions"));
app.use("/api", require("./routes/files"));

// Serve the built React app
const clientDist = path.join(__dirname, "..", "client", "dist");
app.use(express.static(clientDist));

// Any other page (like /join/abc123) gets the React app, which picks the right screen
app.use((req, res, next) => {
  if (
    req.method !== "GET" ||
    req.path.startsWith("/api") ||
    req.path.startsWith("/socket.io")
  ) {
    return next();
  }
  res.sendFile(path.join(clientDist, "index.html"));
});

const PORT = process.env.PORT || 3000;
connectDB().then(() => {
  startCleanup();
  server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
});