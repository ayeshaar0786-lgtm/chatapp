import { useState } from "react";

export default function JoinGroup({ onJoin, connected, connectionError }) {
  const [username, setUsername] = useState(
    () => sessionStorage.getItem("username") || ""
  );
  const [room, setRoom] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    const cleanUsername = username.trim();
    const cleanRoom = room.trim();

    if (!connected || !cleanUsername || !cleanRoom) return;

    onJoin({ username: cleanUsername, room: cleanRoom });
  }

  return (
    <main className="join-group-container">
      <form className="join-group-form" onSubmit={handleSubmit}>
        <h1>Join a Chat Group</h1>

        <label htmlFor="username">Username</label>
        <input
          id="username"
          type="text"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Enter your username"
          maxLength={30}
          required
        />

        <label htmlFor="room">Group name</label>
        <input
          id="room"
          type="text"
          value={room}
          onChange={(event) => setRoom(event.target.value)}
          placeholder="Enter a group name"
          maxLength={50}
          required
        />

        {connectionError && (
          <p className="connection-error" role="alert">
            {connectionError}
          </p>
        )}

        <button type="submit" disabled={!connected}>
          {connected ? "Join Chat" : "Connecting…"}
        </button>
      </form>
    </main>
  );
}