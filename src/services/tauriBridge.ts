import type { ActiveWindowSample, ScreenCapturePayload } from "../types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const CHANNEL_NAME = "lensa-fokus-window-sync";
let broadcastChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  return broadcastChannel;
}

export async function emitCrossWindow<T>(eventName: string, payload: T): Promise<void> {
  if (isTauriRuntime()) {
    const { emit } = await import("@tauri-apps/api/event");
    await emit(eventName, payload);
    return;
  }
  const ch = getBroadcastChannel();
  ch?.postMessage({ eventName, payload });
}

export async function listenCrossWindow<T>(
  eventName: string,
  handler: (payload: T) => void
): Promise<() => void> {
  if (isTauriRuntime()) {
    const { listen } = await import("@tauri-apps/api/event");
    const unlisten = await listen<T>(eventName, (event) => {
      handler(event.payload);
    });
    return unlisten;
  }

  const ch = getBroadcastChannel();
  if (!ch) return () => {};

  const listener = (msg: MessageEvent) => {
    if (msg.data && msg.data.eventName === eventName) {
      handler(msg.data.payload as T);
    }
  };
  ch.addEventListener("message", listener);
  return () => ch.removeEventListener("message", listener);
}

export async function getActiveWindowFromOs(): Promise<ActiveWindowSample | null> {
  if (!isTauriRuntime()) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ActiveWindowSample | null>("get_current_active_window");
}

export async function captureScreenInRam(): Promise<ScreenCapturePayload> {
  if (!isTauriRuntime()) {
    throw new Error("Tangkapan layar RAM membutuhkan runtime desktop Tauri.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ScreenCapturePayload>("capture_screen_base64");
}

export async function setOverlayCursorInteractive(interactive: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("set_overlay_interactive", { interactive });
}

export async function focusMainDashboardWindow(): Promise<void> {
  if (!isTauriRuntime()) {
    window.open("/?window=main", "_blank");
    return;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("focus_main_dashboard");
}

export async function closeDistractingAppOnOs(
  processId: number,
  appName: string,
  windowTitle?: string,
  closeMode: "tab" | "window" = "tab"
): Promise<string> {
  if (!isTauriRuntime()) {
    return `Simulasi Web: ${closeMode === "window" ? "Jendela" : "Tab"} ${appName} ("${windowTitle ?? ""}") ditutup.`;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("close_distracting_app", {
    processId,
    appName,
    windowTitle,
    closeMode,
  });
}

export async function corsSafeFetch(
  input: string,
  init?: RequestInit
): Promise<Response> {
  if (isTauriRuntime()) {
    const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
    return tauriFetch(input, init);
  }
  return window.fetch(input, init);
}
