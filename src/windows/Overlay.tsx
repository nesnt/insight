import { useEffect } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { FocusLensIcon } from "../components/FocusLensIcon";
import { useSessionStore } from "../store/sessionStore";
import { isTauriRuntime } from "../services/tauriBridge";

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function Overlay() {
  const {
    activeSession,
    currentWindow,
    currentStatus,
    assistantReply,
    continuousDistractedSeconds,
    escalationStage,
    settings,
    sendOverlayAction,
    acknowledgeReturnToWork,
    whitelistCurrentWindow15Min,
    closeCurrentDistractingApp,
  } = useSessionStore();

  useEffect(() => {
    document.documentElement.classList.add("overlay-window");
    return () => {
      document.documentElement.classList.remove("overlay-window");
    };
  }, []);

  const handleReturnToWork = async () => {
    await acknowledgeReturnToWork();
    await sendOverlayAction({ type: "acknowledge_return" });
  };

  const handleWhitelist15m = async () => {
    await whitelistCurrentWindow15Min();
    await sendOverlayAction({ type: "whitelist_15m" });
  };

  const handleCloseApp = async () => {
    await closeCurrentDistractingApp();
    await sendOverlayAction({ type: "close_app" });
  };

  // Keyboard Escape dismisses Stage 2/3 intervention card (R-32)
  useEffect(() => {
    if (escalationStage < 2) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void handleReturnToWork();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const inBrowserPreview = !isTauriRuntime();

  if (!activeSession) {
    return (
      <MotionConfig reducedMotion="user">
        <main
          aria-label="Asisten Layar Mengambang"
          className="min-h-screen w-full flex items-end justify-end p-3 select-none"
        >
          {inBrowserPreview ? (
            <div className="rounded-float border border-line bg-surface px-4 py-3 text-sm text-ink max-w-xs shadow-md">
              <div className="flex items-center gap-2.5">
                <FocusLensIcon status="idle" size={28} />
                <div>
                  <p className="font-semibold text-ink">Overlay Siaga</p>
                  <p className="text-xs text-ink-muted">
                    Mulai sesi di jendela Dashboard untuk mengaktifkan pendamping layar.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Anti-flicker Gotcha #2: keep window alive at 0 opacity when no session is active */
            <div className="opacity-0 pointer-events-none" aria-hidden="true" />
          )}
        </main>
      </MotionConfig>
    );
  }

  const isInteractiveStage = escalationStage >= 2;
  const isStage3 = escalationStage === 3 && settings.enableStage3Dimming;

  const statusLabel =
    currentStatus === "privacy_paused"
      ? "Jeda Privasi"
      : currentStatus === "distracted"
      ? escalationStage === 0
        ? `Toleransi ${Math.max(
            0,
            settings.gracePeriodSeconds - continuousDistractedSeconds
          )}d`
        : `Terdistraksi ${formatClock(continuousDistractedSeconds)}`
      : currentStatus === "ambiguous"
      ? "Menimbang Konteks"
      : "Fokus";

  return (
    <MotionConfig reducedMotion="user">
      <main
        aria-label="Asisten Layar Mengambang"
        className={`min-h-screen w-full flex flex-col items-end justify-end p-3 select-none ${
          isInteractiveStage ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        <AnimatePresence mode="wait">
          {isInteractiveStage ? (
            <motion.section
              key="stage-2-card"
              role="dialog"
              aria-modal="false"
              aria-labelledby="overlay-stage2-title"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              className={`w-full max-w-[336px] rounded-float bg-surface p-4 shadow-lg border-2 ${
                isStage3 ? "border-accent" : "border-line"
              }`}
            >
              <div className="flex items-start gap-3">
                <FocusLensIcon
                  status={currentStatus}
                  stage={escalationStage}
                  size={34}
                  className="shrink-0 mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h1
                      id="overlay-stage2-title"
                      className="font-serif text-base font-bold text-ink"
                    >
                      {escalationStage === 3
                        ? "5+ Menit di Luar Target"
                        : "Jeda Pengingat Fokus"}
                    </h1>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-control bg-drift-bg text-drift-ink border border-drift-border">
                      {formatClock(continuousDistractedSeconds)}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm text-ink leading-snug break-words">
                    {assistantReply}
                  </p>

                  {currentWindow && (
                    <p className="mt-1.5 text-xs font-mono text-ink-muted truncate">
                      Aktif: {currentWindow.appName} ({currentWindow.windowTitle})
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => void handleReturnToWork()}
                  className="min-h-[44px] w-full rounded-control bg-accent px-3.5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover active:translate-y-[1px] transition-colors"
                >
                  Kembali ke Target Kerja
                </button>
                <button
                  type="button"
                  onClick={() => void handleWhitelist15m()}
                  className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle active:translate-y-[1px] transition-colors"
                >
                  Ini Bagian dari Kerja (Izinkan 15 Menit)
                </button>
                {currentWindow && (
                  <button
                    type="button"
                    onClick={() => void handleCloseApp()}
                    className="min-h-[44px] w-full rounded-control border border-drift-border bg-drift-bg px-3.5 py-2 text-sm font-semibold text-drift-ink hover:bg-subtle active:translate-y-[1px] transition-colors"
                  >
                    Tutup Aplikasi ({currentWindow.appName})
                  </button>
                )}
              </div>
            </motion.section>
          ) : (
            <motion.div
              key="stage-0-1-pill"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col items-end gap-2 max-w-[320px]"
            >
              {escalationStage === 1 && (
                <div
                  role="status"
                  className="rounded-float border border-drift-border bg-surface px-3.5 py-2.5 text-xs text-ink shadow-md leading-relaxed"
                >
                  <p className="font-semibold text-drift-ink mb-0.5">
                    Pengingat Halus (Tahap 1)
                  </p>
                  <p className="break-words">{assistantReply}</p>
                </div>
              )}

              <div className="inline-flex items-center gap-2.5 rounded-float border border-line bg-surface px-3 py-2 shadow-md">
                <FocusLensIcon
                  status={currentStatus}
                  stage={escalationStage}
                  size={24}
                />
                <div className="text-xs leading-tight">
                  <p className="font-semibold text-ink">{statusLabel}</p>
                  <p className="font-mono text-ink-muted tabular-nums">
                    Fokus {formatClock(activeSession.focusSeconds)}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </MotionConfig>
  );
}
