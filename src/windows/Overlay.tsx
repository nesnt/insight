import { useEffect, useMemo } from "react";
import { FloatingOverlay } from "../components/FloatingOverlay";
import {
  getDerivedActiveTarget,
  getDerivedEscalation,
  useSessionStore,
} from "../store/sessionStore";

export function Overlay() {
  const {
    workSessions,
    activeSessionId,
    activeWindow,
    decision,
    distractedStreakSec,
    settings,
    pomodoroPhase,
    pomodoroRemainingSec,
    stageOverride,
    syncedEscalation,
    overlayVisible,
    gazeStatus,
    gazeAwayStreakSec,
    sendOverlayCommand,
  } = useSessionStore();

  useEffect(() => {
    document.documentElement.classList.add("overlay-window");
    return () => {
      document.documentElement.classList.remove("overlay-window");
    };
  }, []);

  const target = useMemo(
    () => getDerivedActiveTarget(workSessions, activeSessionId),
    [workSessions, activeSessionId]
  );

  const escalation = useMemo(
    () =>
      syncedEscalation ??
      getDerivedEscalation({
        decision,
        distractedStreakSec,
        settings,
        activeWindow,
        pomodoroPhase,
      }),
    [
      activeWindow,
      decision,
      distractedStreakSec,
      pomodoroPhase,
      settings,
      syncedEscalation,
    ]
  );

  const effectiveStage = stageOverride ?? escalation.stage;
  const isInteractive = effectiveStage === "stage2" || effectiveStage === "stage3";

  return (
    <main
      aria-label="Asisten Layar Mengambang"
      className={`min-h-screen w-full flex flex-col items-end justify-end p-1.5 select-none ${
        isInteractive ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      <FloatingOverlay
        visible={overlayVisible}
        standaloneWindow
        target={target}
        activeWindow={activeWindow}
        decision={decision}
        escalation={escalation}
        pomodoroPhase={pomodoroPhase}
        pomodoroRemainingSec={pomodoroRemainingSec}
        enableStage3Border={settings.enableStage3Border}
        enableStage3AutoClose={settings.enableStage3AutoClose}
        stageOverride={stageOverride}
        gazeStatus={gazeStatus}
        gazeAwayStreakSec={gazeAwayStreakSec}
        gazeAwayToleranceSec={settings.gazeAwayToleranceSec ?? 15}
        onReturnToWork={() => void sendOverlayCommand({ type: "return_to_work" })}
        onAllowFor15Min={() => void sendOverlayCommand({ type: "allow_15m" })}
        onCloseDistractingApp={() => void sendOverlayCommand({ type: "close_app" })}
        onDismissCard={() => void sendOverlayCommand({ type: "dismiss_card" })}
      />
    </main>
  );
}
