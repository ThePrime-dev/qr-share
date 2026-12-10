const { Server } = require("socket.io");
const Session = require("../models/Session");
const { safeEqual } = require("../middleware/auth");

function setupSockets(httpServer) {
  const io = new Server(httpServer);

  // SECURITY GUARD for sockets: runs once when a device tries to connect.
  io.use(async (socket, next) => {
    try {
      const { token, hostKey, deviceKey } = socket.handshake.auth || {};

      if (typeof token !== "string") {
        return next(new Error("Missing token"));
      }

      const session = await Session.findOne({
        token,
        expiresAt: { $gt: new Date() },
      }).select("+hostKey +deviceKey");

      if (!session) return next(new Error("Session not found or expired"));

      if (safeEqual(hostKey, session.hostKey)) {
        socket.data.role = "host";
      } else if (safeEqual(deviceKey, session.deviceKey)) {
        socket.data.role = "guest";
      } else {
        return next(new Error("Not allowed"));
      }

      socket.data.token = token;
      next();
    } catch (err) {
      next(new Error("Auth failed"));
    }
  });

  io.on("connection", (socket) => {
    // Put this device in its session's private room
    socket.join(`session:${socket.data.token}`);
    socket.emit("ready", { role: socket.data.role });
  });

  return io;
}

module.exports = { setupSockets };