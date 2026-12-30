import React, { useEffect } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  X,
  XCircle,
} from 'lucide-react';
import {
  ActivityClassification,
  EscalationStage,
  FunnelDecision,
  GazeStatus,
  PomodoroPhase,
  WindowSample,
} from '../types/lensa';
import { EscalationComputation, formatClockTimer } from '../engine/funnel';
import { MascotAvatar, MascotMood } from './MascotAvatar';

function resolveMascotMood(
  stage: EscalationStage,
  classification: ActivityClassification,
  pomodoroPhase: PomodoroPhase
): MascotMood {
  if (stage === 'stage3') return 'angry';
  if (stage === 'stage2') return 'sad';
  if (stage === 'stage1') return 'speak';
  if (stage === 'grace') return 'shocked';
  if (pomodoroPhase !== 'focus' || classification === 'privacy') return 'speak';
  if (classification === 'distraction') return 'shocked';
  return 'sigma';
}

interface FloatingOverlayProps {
  visible: boolean;
  onToggleVisible?: () => void;
  standaloneWindow?: boolean;
  target: string;
  activeWindow: WindowSample;
  decision: FunnelDecision;
  escalation: EscalationComputation;
  pomodoroPhase: PomodoroPhase;
  pomodoroRemainingSec: number;
  enableStage3Border: boolean;
  enableStage3AutoClose: boolean;
  stageOverride: EscalationStage | null;
  gazeStatus?: GazeStatus;
  gazeAwayStreakSec?: number;
  gazeAwayToleranceSec?: number;
  onReturnToWork: () => void;
  onAllowFor15Min: () => void;
  onCloseDistractingApp: () => void;
  onDismissCard: () => void;
}

export const FloatingOverlay: React.FC<FloatingOverlayProps> = ({
  visible,
  onToggleVisible,
  standaloneWindow = false,
  target,
  activeWindow,
  decision,
  escalation,
  pomodoroPhase,
  pomodoroRemainingSec,
  enableStage3Border,
  enableStage3AutoClose,
  stageOverride,
  gazeStatus = 'off',
  gazeAwayStreakSec = 0,
  gazeAwayToleranceSec = 15,
  onReturnToWork,
  onAllowFor15Min,
  onCloseDistractingApp,
  onDismissCard,
}) => {
  const effectiveStage: EscalationStage = stageOverride ?? escalation.stage;
  const isInteractiveCard = effectiveStage === 'stage2' || effectiveStage === 'stage3';
  const showTerracottaFrame = effectiveStage === 'stage3' && enableStage3Border;
  const isGazeDistracted =
    pomodoroPhase === 'focus' &&
    (gazeStatus === 'looking_down' ||
      gazeStatus === 'looking_away' ||
      gazeStatus === 'no_face') &&
    gazeAwayStreakSec >= Math.max(1, gazeAwayToleranceSec);
  const mascotMood = isGazeDistracted
    ? 'shocked'
    : resolveMascotMood(effectiveStage, decision.classification, pomodoroPhase);

  useEffect(() => {
    if (!isInteractiveCard) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismissCard();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInteractiveCard, onDismissCard]);

  if (!standaloneWindow && !visible && !isInteractiveCard && effectiveStage !== 'stage1') {
    return (
      <div className="fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label="Tampilkan pratinjau Floating Overlay"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] shadow-md hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
        >
          <MascotAvatar mood={mascotMood} className="h-5 w-5" />
          <span>Overlay</span>
          <span className="font-mono tabular-nums text-[var(--text-muted)]">
            {formatClockTimer(pomodoroRemainingSec)}
          </span>
        </button>
      </div>
    );
  }

  const wrapperClass = standaloneWindow
    ? 'w-[340px] max-w-[calc(100vw-0.5rem)] flex flex-col items-end'
    : 'fixed bottom-2 right-2 z-40 w-[340px] max-w-[calc(100vw-1rem)] flex flex-col items-end';

  return (
    <>
      {!standaloneWindow && showTerracottaFrame && (
        <div
          aria-hidden="true"
          data-testid="stage3-terracotta-frame"
          className="pointer-events-none fixed inset-0 z-30 border-[5px] border-[var(--accent-terracotta)]/75 transition-opacity duration-200"
        />
      )}

      <aside
        aria-label="Floating Overlay Lensa Fokus"
        data-testid="floating-overlay"
        data-stage={effectiveStage}
        className={wrapperClass}
      >
        {isInteractiveCard ? (
          <div
            role="dialog"
            aria-modal="false"
            aria-labelledby="overlay-card-title"
            className={`rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xl transition-transform duration-200 ${
              effectiveStage === 'stage3'
                ? 'border-2 border-[var(--accent-terracotta)]'
                : 'border border-[var(--accent-amber)]'
            }`}
          >
            <div className="px-4 pt-4 pb-3 border-b border-[var(--border-hairline)] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={`text-xs font-medium flex items-center gap-1.5 ${
                    effectiveStage === 'stage3'
                      ? 'text-[var(--accent-terracotta)]'
                      : 'text-[var(--accent-amber)]'
                  }`}
                >
                  <MascotAvatar mood={mascotMood} className="h-5 w-5" decorative={false} />
                  <span>
                    {effectiveStage === 'stage3'
                      ? 'Tahap 3 · 5m+'
                      : 'Tahap 2 · Esc'}
                  </span>
                </p>
                <h3
                  id="overlay-card-title"
                  className="mt-1 text-base font-semibold leading-snug text-[var(--text-primary)]"
                >
                  Kembali Fokus
                </h3>
              </div>
              <button
                type="button"
                onClick={onDismissCard}
                aria-label="Tutup kartu pengingat fokus"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {decision.reminderMessage ||
                  `Jendela "${activeWindow.windowTitle}" belum selaras dengan target sesi kerja Anda.`}
              </p>

              <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Target aktif</span>
                  <span className="font-medium text-[var(--text-primary)] truncate max-w-[200px]">
                    {target || 'Belum ada target'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Jendela</span>
                  <span className="font-mono text-[var(--text-primary)] truncate max-w-[200px]">
                    {activeWindow.appName}
                  </span>
                </div>
              </div>

              {effectiveStage === 'stage3' && (
                <div className="text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2 pt-0.5">
                  {escalation.protectedFromClose ? (
                    <span className="text-[var(--text-muted)]">
                      Proses sistem ({activeWindow.processName}) dilindungi dari Auto-Close.
                    </span>
                  ) : enableStage3AutoClose ? (
                    <>
                      <span className="text-[var(--accent-terracotta)] font-medium">
                        Auto-Close aktif
                      </span>
                      <span className="font-mono tabular-nums text-[var(--accent-terracotta)] font-semibold">
                        {escalation.autoCloseRemainingSec}d tersisa
                      </span>
                    </>
                  ) : (
                    <span className="text-[var(--text-muted)]">
                      Penanda durasi berlebih aktif (Auto-Close nonaktif).
                    </span>
                  )}
                </div>
              )}

              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  onClick={onReturnToWork}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span>Kembali ke Target Kerja</span>
                </button>

                <button
                  type="button"
                  onClick={onAllowFor15Min}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]" />
                  <span>Ini Bagian dari Kerja (Izinkan 15 Menit)</span>
                </button>

                <button
                  type="button"
                  onClick={onCloseDistractingApp}
                  disabled={escalation.protectedFromClose}
                  className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-terracotta)] ${
                    escalation.protectedFromClose
                      ? 'border-[var(--border-hairline)] text-[var(--text-muted)] opacity-60 cursor-not-allowed'
                      : 'border-[var(--accent-terracotta)]/40 text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10'
                  }`}
                >
                  <XCircle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {escalation.protectedFromClose
                      ? `Dilindungi (${activeWindow.processName})`
                      : `Tutup Aplikasi (${activeWindow.appName})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-2">
            {(effectiveStage === 'stage1' ||
              effectiveStage === 'grace' ||
              decision.classification === 'distraction' ||
              isGazeDistracted) && (
              <div
                role="status"
                aria-live="polite"
                className="w-full max-w-[300px] rounded-xl border border-[var(--accent-amber)]/60 bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-lg text-[var(--text-primary)]"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--accent-amber)] font-medium">
                  <span className="truncate">
                    {isGazeDistracted
                      ? `Tatapan · ${gazeAwayStreakSec}d`
                      : effectiveStage === 'stage1'
                      ? 'Pengingat (Tahap 1)'
                      : `Distraksi · ${escalation.graceRemainingSec}d`}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                    {isGazeDistracted ? 'Kamera' : activeWindow.appName}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {isGazeDistracted
                    ? gazeStatus === 'looking_down'
                      ? 'Kepala menunduk (cek HP?). Kembali ke layar.'
                      : gazeStatus === 'no_face'
                      ? 'Wajah tidak terlihat di kamera.'
                      : 'Tatapan menjauh dari layar.'
                    : decision.reminderMessage ||
                      `Kembali ke "${target || 'target fokus'}".`}
                </p>
              </div>
            )}

            <div
              className={`${
                standaloneWindow ? 'inline-flex' : 'hidden lg:inline-flex'
              } items-center gap-2.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 shadow-md text-[var(--text-primary)]`}
            >
              <MascotAvatar mood={mascotMood} className="h-7 w-7 shrink-0" decorative={false} />
              <span className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)] pr-0.5">
                {formatClockTimer(pomodoroRemainingSec)}
              </span>
              {!standaloneWindow && onToggleVisible && (
                <button
                  type="button"
                  onClick={onToggleVisible}
                  aria-label="Ciutkan Floating Overlay"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {!standaloneWindow && (
              <div className="flex justify-end lg:hidden">
                <button
                  type="button"
                  onClick={onToggleVisible}
                  aria-label="Status Floating Overlay"
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm text-xs font-medium text-[var(--text-primary)] whitespace-nowrap"
                >
                  <MascotAvatar mood={mascotMood} className="h-6 w-6" />
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatClockTimer(pomodoroRemainingSec)}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </>
  );
};
