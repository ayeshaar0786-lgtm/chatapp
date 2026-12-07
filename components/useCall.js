import { useCallback, useEffect, useRef, useState } from "react";

const RTC_CONFIG = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export function useCall(socket) {
  const [call, setCall] = useState(null);
  // call: { peerId, peerName, callType, direction, status }
  // direction: "incoming" | "outgoing", status: "ringing" | "connecting" | "active"
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const callRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const pendingOfferRef = useRef(null);

  const updateCall = useCallback((next) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const teardown = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    pendingIceRef.current = [];
    pendingOfferRef.current = null;
    callRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setCall(null);
  }, []);

  // Add ICE candidates that arrived before the remote description was set
  const flushIce = useCallback(() => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;
    pendingIceRef.current.forEach((candidate) => {
      pc.addIceCandidate(candidate).catch(() => {});
    });
    pendingIceRef.current = [];
  }, []);

  const getMedia = useCallback(async (callType) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === "video",
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const createPeer = useCallback(
    (peerId, callType, stream) => {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        socket.emit("call_signal", {
          to: peerId,
          kind: "ice",
          callType,
          payload: event.candidate.toJSON(),
        });
      };

      pc.ontrack = (event) => {
        setRemoteStream(event.streams[0] ?? new MediaStream([event.track]));
      };

      pc.onconnectionstatechange = () => {
        if (pcRef.current !== pc) return;
        if (pc.connectionState === "connected" && callRef.current) {
          updateCall({ ...callRef.current, status: "active" });
        }
        if (pc.connectionState === "failed") teardown();
      };

      return pc;
    },
    [socket, teardown, updateCall]
  );

  // Handle signals from the other person
  useEffect(() => {
    if (!socket) return undefined;

    function onSignal({ from, username, kind, callType, payload }) {
      const current = callRef.current;

      if (kind === "offer") {
        // Already in a call: decline the new one
        if (current) {
          socket.emit("call_signal", { to: from, kind: "reject", callType });
          return;
        }
        pendingOfferRef.current = { payload };
        updateCall({
          peerId: from,
          peerName: username,
          callType,
          direction: "incoming",
          status: "ringing",
        });
        return;
      }

      // Ignore signals from anyone other than the person in this call
      if (!current || current.peerId !== from) return;

      if (kind === "answer") {
        const pc = pcRef.current;
        if (!pc) return;
        pc.setRemoteDescription(payload)
          .then(() => {
            flushIce();
            if (callRef.current) {
              updateCall({ ...callRef.current, status: "connecting" });
            }
          })
          .catch(teardown);
      } else if (kind === "ice") {
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          pc.addIceCandidate(payload).catch(() => {});
        } else {
          pendingIceRef.current.push(payload);
        }
      } else if (kind === "reject") {
        window.alert(`${current.peerName} declined the call.`);
        teardown();
      } else if (kind === "hangup") {
        teardown();
      }
    }

    socket.on("call_signal", onSignal);
    return () => {
      socket.off("call_signal", onSignal);
    };
  }, [socket, flushIce, teardown, updateCall]);

  const startCall = useCallback(
    async (peerId, peerName, callType) => {
      if (callRef.current) return;
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
        window.alert("Calls are not supported in this browser.");
        return;
      }

      updateCall({
        peerId,
        peerName,
        callType,
        direction: "outgoing",
        status: "ringing",
      });

      try {
        const stream = await getMedia(callType);
        const pc = createPeer(peerId, callType, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("call_signal", {
          to: peerId,
          kind: "offer",
          callType,
          payload: { type: offer.type, sdp: offer.sdp },
        });
      } catch {
        teardown();
        window.alert("Could not start the call. Check camera and microphone access.");
      }
    },
    [socket, getMedia, createPeer, teardown, updateCall]
  );

  const acceptCall = useCallback(async () => {
    const current = callRef.current;
    const offer = pendingOfferRef.current;
    if (!current || !offer) return;

    updateCall({ ...current, status: "connecting" });

    try {
      const stream = await getMedia(current.callType);
      const pc = createPeer(current.peerId, current.callType, stream);
      await pc.setRemoteDescription(offer.payload);
      flushIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      pendingOfferRef.current = null;
      socket.emit("call_signal", {
        to: current.peerId,
        kind: "answer",
        callType: current.callType,
        payload: { type: answer.type, sdp: answer.sdp },
      });
    } catch {
      teardown();
      window.alert("Could not connect the call. Check camera and microphone access.");
    }
  }, [socket, getMedia, createPeer, flushIce, teardown, updateCall]);

  const rejectCall = useCallback(() => {
    const current = callRef.current;
    if (current) {
      socket.emit("call_signal", {
        to: current.peerId,
        kind: "reject",
        callType: current.callType,
      });
    }
    teardown();
  }, [socket, teardown]);

  const hangUp = useCallback(() => {
    const current = callRef.current;
    if (current) {
      socket.emit("call_signal", {
        to: current.peerId,
        kind: "hangup",
        callType: current.callType,
      });
    }
    teardown();
  }, [socket, teardown]);

  // End the call if the component unmounts (for example, when the user clicks Leave)
  useEffect(() => () => hangUp(), [hangUp]);

  return {
    call,
    localStream,
    remoteStream,
    startCall,
    acceptCall,
    rejectCall,
    hangUp,
  };
}