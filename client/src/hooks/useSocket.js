import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

const EVENTS = [
  "device:pending",
  "session:approved",
  "session:denied",
  "file:new",
  "file:removed",
  "session:ended",
];

export default function useSocket({ token, hostKey, deviceKey }, handlers) {
  // We keep the newest handler functions in a "ref" so that the socket
  // does not have to reconnect every time the screen redraws.
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    // Not ready yet (no session or no key)? Do nothing.
    if (!token || !(hostKey || deviceKey)) return;

    const socket = io({ auth: { token, hostKey, deviceKey } });

    EVENTS.forEach((eventName) => {
      socket.on(eventName, (data) => handlersRef.current[eventName]?.(data));
    });

    // Cleanup: runs when the page closes or the keys change
    return () => socket.disconnect();
  }, [token, hostKey, deviceKey]);
}