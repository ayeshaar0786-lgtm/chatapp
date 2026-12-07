import { useEffect, useRef, useState } from "react";
import { useCall } from "./useCall.js";
import CallOverlay from "./CallOverlay.jsx";
import ChatOptionsMenu from "./ChatOptionsMenu.jsx";

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const MAX_RECORD_SECONDS = 120;

// Inline SVG icons use currentColor, so they match the button color
function VoiceIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}

function AttachIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
}

function MessageBody({ msg }) {
  const type = msg.type || "text";

  if (type === "image" && msg.data) {
    return (
      <div className="chat-media-wrap">
        <img
          src={msg.data}
          alt={msg.text || "Shared image"}
          className="chat-media chat-image"
        />
        {msg.text ? <span className="chat-media-caption">{msg.text}</span> : null}
      </div>
    );
  }

  if (type === "video" && msg.data) {
    return (
      <div className="chat-media-wrap">
        <video src={msg.data} controls className="chat-media chat-video" />
        {msg.text ? <span className="chat-media-caption">{msg.text}</span> : null}
      </div>
    );
  }

  if (type === "audio" && msg.data) {
    return (
      <div className="chat-media-wrap">
        <audio src={msg.data} controls className="chat-audio" />
      </div>
    );
  }

  return <span>{msg.text}</span>;
}

export default function ChatRoom({ username, room, socket, onLeave }) {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [isRecording, setIsRecording] = useState(false);

  const fileInputRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const busyRef = useRef(false); // true from mic request until recording finishes
  const mountedRef = useRef(false);

  const {
    call,
    localStream,
    remoteStream,
    startCall,
    acceptCall,
    rejectCall,
    hangUp,
  } = useCall(socket);

  // Incoming messages
  useEffect(() => {
    if (!socket) return;

    const onReceive = (msg) => {
      setMessages((prev) => [...prev, msg]);
    };

    socket.on("receive_message", onReceive);
    return () => {
      socket.off("receive_message", onReceive);
    };
  }, [socket]);

  // Member list for this room
  useEffect(() => {
    if (!socket) return;

    const onUsers = (list) => setUsers(list);

    socket.on("room_users", onUsers);
    return () => {
      socket.off("room_users", onUsers);
    };
  }, [socket]);

  // Clear messages and members when the room changes
  useEffect(() => {
    setMessages([]);
    setUsers([]);
  }, [room]);

  // End the call if the other person has left the room
  useEffect(() => {
    if (call && !users.some((user) => user.id === call.peerId)) {
      hangUp();
    }
  }, [users, call, hangUp]);

  // Release the mic and stop recording when this component unmounts (e.g. on Leave)
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      clearTimeout(timerRef.current);

      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null; // don't send a message on unmount
        recorder.stop();
      }
      releaseMic();
    };
  }, []);

  const otherUsers = socket ? users.filter((user) => user.id !== socket.id) : [];

  function emitPacket(packet) {
    socket.emit("send_message", { ...packet, room, username });
  }

  function handleSend(event) {
    event.preventDefault();
    if (!message.trim()) return;

    emitPacket({ type: "text", text: message.trim() });
    setMessage("");
  }

  function handleMediaSelect(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");

    if (!isImage && !isVideo) {
      window.alert("Please choose an image or video file.");
      return;
    }

    if (file.size > MAX_MEDIA_BYTES) {
      window.alert("File is too large. Maximum size is 5 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      emitPacket({
        type: isImage ? "image" : "video",
        text: file.name,
        data: reader.result,
      });
    };
    reader.onerror = () => {
      window.alert("Could not read that file.");
    };
    reader.readAsDataURL(file);
  }

  function releaseMic() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  async function startRecording() {
    if (busyRef.current) return;

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      window.alert("Voice messages are not supported in this browser.");
      return;
    }

    busyRef.current = true;

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      busyRef.current = false;
      window.alert("Microphone access was denied.");
      return;
    }

    // Left the room while the permission prompt was open
    if (!mountedRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      busyRef.current = false;
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];

    const recorder = new MediaRecorder(stream);
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };

    recorder.onstop = () => {
      clearTimeout(timerRef.current);

      const blob = new Blob(chunksRef.current, {
        type: recorder.mimeType || "audio/webm",
      });
      chunksRef.current = [];
      releaseMic();
      busyRef.current = false;
      setIsRecording(false);

      if (blob.size === 0) return;
      if (blob.size > MAX_MEDIA_BYTES) {
        window.alert("Voice message is too long.");
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        emitPacket({ type: "audio", text: "Voice message", data: reader.result });
      };
      reader.onerror = () => {
        window.alert("Could not send the voice message.");
      };
      reader.readAsDataURL(blob);
    };

    recorder.start();
    setIsRecording(true);
    timerRef.current = setTimeout(stopRecording, MAX_RECORD_SECONDS * 1000);
  }

  function stopRecording() {
    clearTimeout(timerRef.current);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }

  function handleMicClick() {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }

  return (
    <div className="chatroom-container">
      <div className="chatroom-header">
        <h2>Room: {room}</h2>
        <ChatOptionsMenu
          users={otherUsers}
          busy={Boolean(call)}
          onCall={(user, callType) => startCall(user.id, user.username, callType)}
          onLeave={onLeave}
        />
      </div>

      <div className="chat-messages">
        {messages.map((msg, idx) =>
          msg.type === "system" ? (
            <div key={idx} className="chat-system">
              {msg.message}
            </div>
          ) : (
            <div
              key={idx}
              className={`chat-message${msg.username === username ? " own" : ""}`}
            >
              <span className="chat-username">{msg.username}:</span>{" "}
              <MessageBody msg={msg} />
            </div>
          )
        )}
      </div>

      <form className="chat-input-form" onSubmit={handleSend}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          className="chat-file-input"
          onChange={handleMediaSelect}
          aria-hidden
          tabIndex={-1}
        />
        <button
          type="button"
          className="attach-btn"
          title="Send image or video"
          aria-label="Send image or video"
          onClick={() => fileInputRef.current?.click()}
        >
          <AttachIcon />
        </button>
        <button
          type="button"
          className={`mic-btn${isRecording ? " recording" : ""}`}
          title={isRecording ? "Stop recording" : "Record voice message"}
          aria-label={isRecording ? "Stop recording" : "Record voice message"}
          onClick={handleMicClick}
        >
          {isRecording ? <StopIcon /> : <VoiceIcon />}
        </button>
        <input
          type="text"
          placeholder="Type a message..."
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          autoFocus
        />
        <button type="submit">Send</button>
      </form>

      <CallOverlay
        call={call}
        localStream={localStream}
        remoteStream={remoteStream}
        onAccept={acceptCall}
        onReject={rejectCall}
        onHangUp={hangUp}
      />
    </div>
  );
}