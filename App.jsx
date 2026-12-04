import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import JoinGroup from "./components/joinGroup";
import ChatRoom from "./components/ChatRoom";
import "./app.css";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  "https://wharsachat-production-ae1fccda.up.railway.app";

// One socket for the whole app, created once at module load.
// Default transport (polling first, then upgrade to WebSocket) is what Railway accepted.
// Retries are limited so the browser does not flood the server.
const socket = io(SOCKET_URL, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 3000,
  reconnectionDelayMax: 15000,
});

function JoinPage({ connected, connectionError }) {
  const navigate = useNavigate();

  function handleJoin({ username, room }) {
    sessionStorage.setItem("username", username);
    navigate(`/chat/${encodeURIComponent(room)}`);
  }

  return (
    <JoinGroup
      onJoin={handleJoin}
      connected={connected}
      connectionError={connectionError}
    />
  );
}

function ChatPage({ connected }) {
  const { room = "" } = useParams();
  const navigate = useNavigate();
  const username = sessionStorage.getItem("username");

  // Join the room whenever connected. Runs again after every reconnect.
  useEffect(() => {
    if (!connected || !username || !room) return;
    socket.emit("join_room", { username, room });
  }, [connected, username, room]);

  if (!username) {
    return <Navigate to="/" replace />;
  }

  function handleLeave() {
    socket.emit("leave_room");
    sessionStorage.removeItem("username");
    navigate("/");
  }

  return (
    <ChatRoom
      username={username}
      room={room}
      socket={socket}
      onLeave={handleLeave}
    />
  );
}

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [connectionError, setConnectionError] = useState("");

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      setConnectionError("");
      console.log("Connected to chat server");
    };

    const onDisconnect = () => {
      setConnected(false);
      console.log("Disconnected from chat server");
    };

    const onConnectError = (error) => {
      setConnected(false);
      setConnectionError(
        "Cannot connect to the chat server. Check that it is running."
      );
      console.error("Socket connection error:", error.message);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);

    // Sync state if the socket connected before this effect ran
    if (socket.connected) setConnected(true);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
    };
  }, []);

  return (
    <Routes>
      <Route
        path="/"
        element={
          <JoinPage connected={connected} connectionError={connectionError} />
        }
      />
      <Route path="/chat/:room" element={<ChatPage connected={connected} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}