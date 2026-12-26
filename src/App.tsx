import { useEffect, useMemo } from "react";
import { useSessionStore } from "./store/sessionStore";
import { Dashboard } from "./windows/Dashboard";
import { Overlay } from "./windows/Overlay";

function detectWindowRole(): "main" | "overlay" {
  if (typeof window === "undefined") return "main";
  const params = new URLSearchParams(window.location.search);
  return params.get("window") === "overlay" ? "overlay" : "main";
}

export function App() {
  const role = useMemo(() => detectWindowRole(), []);
  const hydrate = useSessionStore((s) => s.hydrate);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void hydrate(role).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [hydrate, role]);

  if (role === "overlay") {
    return <Overlay />;
  }
  return <Dashboard />;
}
