const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3001;

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

// Reflect only the single matching origin, so the header value is always valid
const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ["GET", "POST"],
};

const MAX_TEXT_LENGTH = 2000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;

const app = express();
app.use(cors(corsOptions));

app.get("/", (req, res) => {
  res.send("Chat server is running.");
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: corsOptions,
  maxHttpBufferSize: MAX_BUFFER_BYTES,
});