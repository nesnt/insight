import { useEffect, useMemo, useState } from "react";
import { useSessionStore } from "./store/sessionStore";
import { Dashboard } from "./windows/Dashboard";
import { Overlay } from "./windows/Overlay";
import { MascotLoader } from "./components/MascotLoader";

function detectWindowRole(): "main" | "overlay" {
  if (typeof window === "undefined") return "main";
  const params = new URLSearchParams(window.location.search);
  return params.get("window") === "overlay" ? "overlay" : "main";
}

export function App() {
  const role = useMemo(() => detectWindowRole(), []);
  const hydrate = useSessionStore((s) => s.hydrate);
  const isHydrated = useSessionStore((s) => s.isHydrated);
  const [minDelayDone, setMinDelayDone] = useState(role === "overlay");

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void hydrate(role).then((fn) => {
      if (cancelled) {
        fn();
      } else {
        cleanup = fn;
      }
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [hydrate, role]);

  useEffect(() => {
    if (role === "overlay") return;
    const timerId = window.setTimeout(() => {
      setMinDelayDone(true);
    }, 950);
    return () => window.clearTimeout(timerId);
  }, [role]);

  if (role === "overlay") {
    return <Overlay />;
  }

  return (
    <>
      <Dashboard />
      {(!isHydrated || !minDelayDone) && <MascotLoader variant="fullscreen" />}
    </>
  );
}
