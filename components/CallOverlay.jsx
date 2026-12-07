import { useEffect, useRef, useState } from "react";

export default function CallOverlay({
  call,
  localStream,
  remoteStream,
  onAccept,
  onReject,
  onHangUp,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  // Each new call starts with mic and camera on
  useEffect(() => {
    setMuted(false);
    setCameraOff(false);
  }, [localStream]);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  if (!call) return null;

  const isVideo = call.callType === "video";
  const kindLabel = isVideo ? "video call" : "voice call";
  const initial = call.peerName.charAt(0).toUpperCase();

  // Incoming call: show Accept and Decline
  if (call.direction === "incoming" && call.status === "ringing") {
    return (
      <div className="call-overlay" role="dialog" aria-modal="true">
        <div className="call-card">
          <div className="call-avatar">{initial}</div>
          <p className="call-title">{call.peerName}</p>
          <p className="call-status">Incoming {kindLabel}…</p>
          <div className="call-controls">
            <button type="button" className="call-btn decline" onClick={onReject}>
              Decline
            </button>
            <button type="button" className="call-btn accept" onClick={onAccept}>
              Accept
            </button>
          </div>
        </div>
      </div>
    );
  }

  const statusText =
    call.status === "active"
      ? "Connected"
      : call.status === "connecting"
        ? "Connecting…"
        : "Calling…";

  function toggleMute() {
    const next = !muted;
    localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    setMuted(next);
  }

  function toggleCamera() {
    const next = !cameraOff;
    localStream?.getVideoTracks().forEach((track) => {
      track.enabled = !next;
    });
    setCameraOff(next);
  }

  return (
    <div className="call-overlay" role="dialog" aria-modal="true">
      <div className="call-card">
        <p className="call-title">{call.peerName}</p>
        <p className="call-status">
          {statusText} · {kindLabel}
        </p>

        <div className="call-stage">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`call-remote${isVideo ? "" : " is-audio"}`}
          />
          {!isVideo && <div className="call-avatar">{initial}</div>}
          {isVideo && localStream && (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="call-local"
            />
          )}
        </div>

        <div className="call-controls">
          <button
            type="button"
            className={`call-btn toggle${muted ? " off" : ""}`}
            onClick={toggleMute}
          >
            {muted ? "Unmute" : "Mute"}
          </button>
          {isVideo && (
            <button
              type="button"
              className={`call-btn toggle${cameraOff ? " off" : ""}`}
              onClick={toggleCamera}
            >
              {cameraOff ? "Camera on" : "Camera off"}
            </button>
          )}
          <button type="button" className="call-btn decline" onClick={onHangUp}>
            End
          </button>
        </div>
      </div>
    </div>
  );
}