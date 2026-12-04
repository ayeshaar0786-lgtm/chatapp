const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3001;

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

const MAX_TEXT_LENGTH = 2000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;

const app = express();
app.use(cors({ origin: allowedOrigins, methods: ["GET", "POST"] }));

app.get("/", (req, res) => {
  res.send("Chat server is running.");
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: { origin: allowedOrigins, methods: ["GET", "POST"] },
  maxHttpBufferSize: MAX_BUFFER_BYTES,
});

function systemMessage(message) {
  return { type: "system", message, time: new Date().toISOString() };
}

function leaveCurrentRoom(socket) {
  const room = socket.data.room;
  if (!room) return;

  socket.to(room).emit(
    "receive_message",
    systemMessage(`${socket.data.username} left the chat.`)
  );
  socket.leave(room);
  socket.data.room = null;
}

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("join_room", (payload = {}) => {
    const room = String(payload.room || "").trim();
    const username = String(payload.username || "").trim() || "Guest";
    if (!room) return;

    if (socket.data.room === room && socket.data.username === username) return;

    leaveCurrentRoom(socket);

    socket.join(room);
    socket.data.room = room;
    socket.data.username = username;

    socket.to(room).emit(
      "receive_message",
      systemMessage(`${username} joined the chat.`)
    );
  });

  socket.on("send_message", (packet = {}) => {
    const room = socket.data.room;
    if (!room) return;

    const type = ["text", "image", "video"].includes(packet.type)
      ? packet.type
      : "text";
    const text =
      typeof packet.text === "string" ? packet.text.slice(0, MAX_TEXT_LENGTH) : "";
    const data = typeof packet.data === "string" ? packet.data : undefined;

    if (type === "text" && !text.trim()) return;
    if (type !== "text" && (!data || !data.startsWith("data:"))) return;

    io.to(room).emit("receive_message", {
      type,
      text,
      data,
      username: socket.data.username || "Guest",
      time: new Date().toISOString(),
    });
  });

  socket.on("leave_room", () => leaveCurrentRoom(socket));

  socket.on("disconnect", () => {
    leaveCurrentRoom(socket);
    console.log("Client disconnected:", socket.id);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Chat server running at http://localhost:${PORT}`);
});