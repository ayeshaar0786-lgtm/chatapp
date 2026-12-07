import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import JoinGroup from "./components/joinGroup.jsx";
import ChatRoom from "./components/ChatRoom.jsx";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:3001";

// One socket for the whole app. autoConnect is off, so the effect below controls when it connects.
const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ["websocket", "polling"],
});

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [connectionError, setConnectionError] = useState("");
  const [session, setSession] = useState(null); // { username, room } after joining
  const sessionRef = useRef(null);

  useEffect(() => {
    function onConnect() {
      setConnected(true);
      setConnectionError("");
      // After a reconnect, rejoin the room automatically
      if (sessionRef.current) socket.emit("join_room", sessionRef.current);
    }

    function onDisconnect(reason) {
      setConnected(false);
      // "io client disconnect" means we disconnected on purpose (unmount), so no message
      if (reason !== "io client disconnect") {
        setConnectionError("Connection lost. Reconnecting...");
      }
    }

    function onConnectError() {
      setConnected(false);
      setConnectionError("Could not reach the chat server. Retrying...");
    }

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.connect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.disconnect();
    };
  }, []);

  function handleJoin(username, room) {
    const next = { username, room };
    sessionRef.current = next;
    setSession(next);
    if (socket.connected) socket.emit("join_room", next);
  }

  function handleLeave() {
    socket.emit("leave_room");
    sessionRef.current = null;
    setSession(null);
  }

  if (!session) {
    return (
      <JoinGroup
        connected={connected}
        connectionError={connectionError}
        onJoin={handleJoin}
      />
    );
  }

  return (
    <ChatRoom
      username={session.username}
      room={session.room}
      socket={socket}
      onLeave={handleLeave}
    />
  );
}