import { useEffect, useRef, useState } from "react";

function PhoneIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="M16 10l6-3v10l-6-3z" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="19" r="2" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export default function ChatOptionsMenu({ users, busy, onCall, onLeave }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return undefined;

    function onPointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    }

    function onKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleCall(user, callType) {
    setOpen(false);
    onCall(user, callType);
  }

  function handleLeave() {
    setOpen(false);
    onLeave();
  }

  return (
    <div className="options-menu" ref={wrapRef}>
      <button
        type="button"
        className="options-btn"
        aria-label="Options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <DotsIcon />
      </button>

      {open && (
        <div className="options-list" role="menu">
          <div className="options-head">
            <span className="options-title">Group options</span>
            <span className="options-subtitle">
              {busy ? "A call is in progress" : `${users.length} other ${users.length === 1 ? "person" : "people"} here`}
            </span>
          </div>

          <div className="options-section">Start a call</div>

          {users.length === 0 && (
            <p className="options-empty">
              No one else is here yet. Open this room in another tab to test calls.
            </p>
          )}

          {users.map((user) => (
            <div key={user.id} className="options-user">
              <span className="options-avatar" aria-hidden="true">
                {user.username.charAt(0).toUpperCase()}
              </span>
              <span className="options-name">{user.username}</span>
              <div className="options-actions">
                <button
                  type="button"
                  className="options-icon-btn voice"
                  title={`Voice call ${user.username}`}
                  aria-label={`Voice call ${user.username}`}
                  disabled={busy}
                  onClick={() => handleCall(user, "audio")}
                >
                  <PhoneIcon />
                </button>
                <button
                  type="button"
                  className="options-icon-btn video"
                  title={`Video call ${user.username}`}
                  aria-label={`Video call ${user.username}`}
                  disabled={busy}
                  onClick={() => handleCall(user, "video")}
                >
                  <VideoIcon />
                </button>
              </div>
            </div>
          ))}

          <div className="options-divider" />

          <button
            type="button"
            role="menuitem"
            className="options-leave"
            onClick={handleLeave}
          >
            <LogoutIcon />
            Leave group
          </button>
        </div>
      )}
    </div>
  );
}