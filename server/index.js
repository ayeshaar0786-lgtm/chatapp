const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3001;

const MAX_TEXT_LENGTH = 2000;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // decoded file size limit
const MAX_BUFFER_BYTES = 10 * 1024 * 1024; // base64 adds ~33%, so this fits a 5 MB file

const MEDIA_PREFIXES = {
  image: "data:image/",
  video: "data:video/",
  audio: "data:audio/",
};
const CALL_KINDS = ["offer", "answer", "ice", "hangup", "reject"];

const app = express();
app.use(cors({ origin: "*" }));

app.get("/", (req, res) => {
  res.send("Chat server is running.");
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  maxHttpBufferSize: MAX_BUFFER_BYTES,
});

function systemMessage(message) {
  return { type: "system", message, time: new Date().toISOString() };
}

function isValidMedia(type, data) {
  const prefix = MEDIA_PREFIXES[type];
  if (!prefix || typeof data !== "string" || !data.startsWith(prefix)) return false;

  const base64 = data.split(",")[1] || "";
  const approxBytes = (base64.length * 3) / 4;
  return approxBytes <= MAX_FILE_BYTES;
}

// Sends the list of users in a room to everyone in it
async function broadcastUsers(room) {
  const sockets = await io.in(room).fetchSockets();
  const users = sockets.map((s) => ({ id: s.id, username: s.data.username }));
  io.to(room).emit("room_users", users);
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
  broadcastUsers(room);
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
    broadcastUsers(room);
  });

  socket.on("send_message", (packet = {}) => {
    const room = socket.data.room;
    if (!room) return;

    const type = ["text", "image", "video", "audio"].includes(packet.type)
      ? packet.type
      : "text";
    const text =
      typeof packet.text === "string" ? packet.text.slice(0, MAX_TEXT_LENGTH) : "";

    let data;
    if (type === "text") {
      if (!text.trim()) return;
    } else {
      if (!isValidMedia(type, packet.data)) return;
      data = packet.data;
    }

    io.to(room).emit("receive_message", {
      type,
      text,
      data,
      username: socket.data.username || "Guest",
      time: new Date().toISOString(),
    });
  });

  // Relays WebRTC call signals (offer, answer, ice, hangup, reject)
  // to one specific user in the same room
  socket.on("call_signal", ({ to, kind, callType, payload } = {}) => {
    const room = socket.data.room;
    if (!room || !CALL_KINDS.includes(kind)) return;

    const target = io.sockets.sockets.get(to);
    if (!target || target.data.room !== room) return;

    target.emit("call_signal", {
      from: socket.id,
      username: socket.data.username,
      kind,
      callType, // "audio" or "video"
      payload,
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