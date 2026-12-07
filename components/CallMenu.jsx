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

export default function CallMenu({ name, disabled, onCall }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  // Hide the menu if a call starts or the button becomes disabled
  const isOpen = open && !disabled;

  // Close on outside click or Escape
  useEffect(() => {
    if (!isOpen) return undefined;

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
  }, [isOpen]);

  function choose(callType) {
    setOpen(false);
    onCall(callType);
  }

  return (
    <div className="call-menu" ref={wrapRef}>
      <button
        type="button"
        className="call-action"
        title={`Call ${name}`}
        aria-label={`Call ${name}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
      >
        <PhoneIcon />
      </button>

      {isOpen && (
        <div className="call-menu-list" role="menu">
          <button
            type="button"
            role="menuitem"
            className="call-menu-item"
            onClick={() => choose("audio")}
          >
            <PhoneIcon />
            Voice call
          </button>
          <button
            type="button"
            role="menuitem"
            className="call-menu-item"
            onClick={() => choose("video")}
          >
            <VideoIcon />
            Video call
          </button>
        </div>
      )}
    </div>
  );
}