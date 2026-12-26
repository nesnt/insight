import { create } from "zustand";
import type {
  ActiveWindowSample,
  ActivityLogEntry,
  AiSettings,
  EscalationStage,
  FilterRule,
  FocusSessionRecord,
  FocusStatus,
  RuleType,
  ThemeMode,
  TokenUsageSummary,
} from "../types";
import {
  DEFAULT_AI_SETTINGS,
  deleteRule as dbDeleteRule,
  loadAiSettings,
  loadRecentActivityLogs,
  loadRules,
  loadSessions,
  loadThemePreference,
  saveAiSettings,
  saveRule as dbSaveRule,
  saveThemePreference,
  upsertActivityLog,
  upsertSessionRecord,
} from "../services/db";
import { runSmartContextFunnel } from "../services/funnel";
import {
  closeDistractingAppOnOs,
  emitCrossWindow,
  focusMainDashboardWindow,
  getActiveWindowFromOs,
  isTauriRuntime,
  listenCrossWindow,
  setOverlayCursorInteractive,
} from "../services/tauriBridge";

export interface SyncedSnapshot {
  theme: ThemeMode;
  activeSession: FocusSessionRecord | null;
  currentWindow: ActiveWindowSample | null;
  currentStatus: FocusStatus;
  currentReason: string;
  assistantReply: string;
  lastLayerUsed: 1 | 2 | 3;
  continuousDistractedSeconds: number;
  escalationStage: EscalationStage;
  isEvaluatingAi: boolean;
  sessionTokenUsage: TokenUsageSummary;
  gracePeriodSeconds: number;
  enableStage3Dimming: boolean;
}

type OverlayCommand =
  | { type: "acknowledge_return" }
  | { type: "whitelist_15m" }
  | { type: "close_app" }
  | { type: "open_dashboard" }
  | { type: "request_snapshot" };

interface SessionStoreState {
  isHydrated: boolean;
  isLoadingData: boolean;
  errorMessage: string | null;
  theme: ThemeMode;
  activeSession: FocusSessionRecord | null;
  pastSessions: FocusSessionRecord[];
  activityLogs: ActivityLogEntry[];
  rules: FilterRule[];
  settings: AiSettings;

  currentWindow: ActiveWindowSample | null;
  currentStatus: FocusStatus;
  currentReason: string;
  assistantReply: string;
  lastLayerUsed: 1 | 2 | 3;
  continuousDistractedSeconds: number;
  escalationStage: EscalationStage;
  isEvaluatingAi: boolean;
  sessionTokenUsage: TokenUsageSummary;

  hydrate: (role: "main" | "overlay") => Promise<() => void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  toggleTheme: () => Promise<void>;
  clearError: () => void;

  startSession: (goalText: string) => Promise<void>;
  stopSession: () => Promise<void>;

  ingestWindowSample: (sample: ActiveWindowSample) => Promise<void>;
  tickOneSecond: () => Promise<void>;

  addRule: (pattern: string, ruleType: RuleType) => Promise<void>;
  removeRule: (ruleId: string) => Promise<void>;
  whitelistCurrentWindow15Min: () => Promise<void>;
  acknowledgeReturnToWork: () => Promise<void>;
  closeCurrentDistractingApp: () => Promise<void>;
  updateSettings: (next: AiSettings) => Promise<void>;
  fastForwardDistractionForTest: (seconds: number) => void;
  sendOverlayAction: (cmd: OverlayCommand) => Promise<void>;
}

export function computeEscalationStage(
  distractedSeconds: number,
  graceSeconds: number
): EscalationStage {
  const stage1Threshold = Math.max(graceSeconds, 0);
  if (distractedSeconds < stage1Threshold) return 0;
  if (distractedSeconds < 180) return 1;
  if (distractedSeconds < 300) return 2;
  return 3;
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

let activeLogCursor: ActivityLogEntry | null = null;
let ticksSinceDbFlush = 0;
let evaluationCounter = 0;
let autoCloseAttemptedKey: string | null = null;

export const useSessionStore = create<SessionStoreState>((set, get) => {
  const broadcastSnapshot = async () => {
    const s = get();
    const snap: SyncedSnapshot = {
      theme: s.theme,
      activeSession: s.activeSession,
      currentWindow: s.currentWindow,
      currentStatus: s.currentStatus,
      currentReason: s.currentReason,
      assistantReply: s.assistantReply,
      lastLayerUsed: s.lastLayerUsed,
      continuousDistractedSeconds: s.continuousDistractedSeconds,
      escalationStage: s.escalationStage,
      isEvaluatingAi: s.isEvaluatingAi,
      sessionTokenUsage: s.sessionTokenUsage,
      gracePeriodSeconds: s.settings.gracePeriodSeconds,
      enableStage3Dimming: s.settings.enableStage3Dimming,
    };
    await emitCrossWindow("lensa-fokus-snapshot", snap);
  };

  return {
    isHydrated: false,
    isLoadingData: true,
    errorMessage: null,
    theme: "light",
    activeSession: null,
    pastSessions: [],
    activityLogs: [],
    rules: [],
    settings: DEFAULT_AI_SETTINGS,

    currentWindow: null,
    currentStatus: "idle",
    currentReason: "Belum ada sesi fokus yang berjalan.",
    assistantReply: "Tentukan target kerjamu saat siap memulai.",
    lastLayerUsed: 1,
    continuousDistractedSeconds: 0,
    escalationStage: 0,
    isEvaluatingAi: false,
    sessionTokenUsage: {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      requestCount: 0,
    },

    hydrate: async (role) => {
      set({ isLoadingData: true, errorMessage: null });
      const cleanups: Array<() => void> = [];

      try {
        const [theme, rules, sessions, logs, settings] = await Promise.all([
          loadThemePreference(),
          loadRules(),
          loadSessions(),
          loadRecentActivityLogs(40),
          loadAiSettings(),
        ]);

        applyThemeToDom(theme);
        set({
          theme,
          rules,
          pastSessions: sessions,
          activityLogs: logs,
          settings,
          isHydrated: true,
          isLoadingData: false,
        });

        if (role === "overlay") {
          const unlistenSnap = await listenCrossWindow<SyncedSnapshot>(
            "lensa-fokus-snapshot",
            (snap) => {
              applyThemeToDom(snap.theme);
              const prevStage = get().escalationStage;
              set({
                theme: snap.theme,
                activeSession: snap.activeSession,
                currentWindow: snap.currentWindow,
                currentStatus: snap.currentStatus,
                currentReason: snap.currentReason,
                assistantReply: snap.assistantReply,
                lastLayerUsed: snap.lastLayerUsed,
                continuousDistractedSeconds: snap.continuousDistractedSeconds,
                escalationStage: snap.escalationStage,
                isEvaluatingAi: snap.isEvaluatingAi,
                settings: {
                  ...get().settings,
                  gracePeriodSeconds: snap.gracePeriodSeconds,
                  enableStage3Dimming: snap.enableStage3Dimming,
                },
              });
              // Audit Fix #2: toggle click-through off ONLY when Stage 2+ interactive card is shown
              const needsClicks = snap.escalationStage >= 2;
              const prevNeededClicks = prevStage >= 2;
              if (needsClicks !== prevNeededClicks) {
                void setOverlayCursorInteractive(needsClicks);
              }
            }
          );
          cleanups.push(unlistenSnap);
          await setOverlayCursorInteractive(false);
          await emitCrossWindow<OverlayCommand>("lensa-fokus-overlay-cmd", {
            type: "request_snapshot",
          });
        } else {
          // Main coordinator window
          const unlistenCmd = await listenCrossWindow<OverlayCommand>(
            "lensa-fokus-overlay-cmd",
            (cmd) => {
              if (cmd.type === "request_snapshot") {
                void broadcastSnapshot();
              } else if (cmd.type === "acknowledge_return") {
                void get().acknowledgeReturnToWork();
              } else if (cmd.type === "whitelist_15m") {
                void get().whitelistCurrentWindow15Min();
              } else if (cmd.type === "close_app") {
                void get().closeCurrentDistractingApp();
              } else if (cmd.type === "open_dashboard") {
                void focusMainDashboardWindow();
              }
            }
          );
          cleanups.push(unlistenCmd);

          if (isTauriRuntime()) {
            const { listen } = await import("@tauri-apps/api/event");
            const unlistenWin = await listen<ActiveWindowSample>(
              "active-window-changed",
              (ev) => {
                void get().ingestWindowSample(ev.payload);
              }
            );
            cleanups.push(unlistenWin);

            const initialWin = await getActiveWindowFromOs();
            if (initialWin) {
              void get().ingestWindowSample(initialWin);
            }
          }

          const timerId = window.setInterval(() => {
            void get().tickOneSecond();
          }, 1000);
          cleanups.push(() => window.clearInterval(timerId));
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal memuat penyimpanan lokal.";
        set({ isLoadingData: false, isHydrated: true, errorMessage: msg });
      }

      return () => {
        for (const fn of cleanups) fn();
      };
    },

    setTheme: async (theme) => {
      applyThemeToDom(theme);
      set({ theme });
      await saveThemePreference(theme);
      await broadcastSnapshot();
    },

    toggleTheme: async () => {
      const next: ThemeMode = get().theme === "light" ? "dark" : "light";
      await get().setTheme(next);
    },

    clearError: () => set({ errorMessage: null }),

    startSession: async (goalText) => {
      const trimmed = goalText.trim();
      if (!trimmed) return;

      const newSession: FocusSessionRecord = {
        id: `ses_${Date.now()}`,
        goalText: trimmed,
        startedAt: Date.now(),
        endedAt: null,
        focusSeconds: 0,
        distractedSeconds: 0,
        pausedSeconds: 0,
      };

      activeLogCursor = null;
      ticksSinceDbFlush = 0;

      set({
        activeSession: newSession,
        currentStatus: "focused",
        currentReason: "Sesi baru dimulai. Menunggu pembacaan jendela aktif.",
        assistantReply: "Fokus dimulai. Kerjakan satu langkah demi satu langkah.",
        continuousDistractedSeconds: 0,
        escalationStage: 0,
        errorMessage: null,
        sessionTokenUsage: {
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          requestCount: 0,
        },
      });

      await upsertSessionRecord(newSession);
      await broadcastSnapshot();

      const currentWin = get().currentWindow;
      if (currentWin) {
        await get().ingestWindowSample(currentWin);
      }
    },

    stopSession: async () => {
      const active = get().activeSession;
      if (!active) return;

      if (activeLogCursor) {
        await upsertActivityLog(activeLogCursor);
        activeLogCursor = null;
      }

      const completed: FocusSessionRecord = {
        ...active,
        endedAt: Date.now(),
      };
      await upsertSessionRecord(completed);

      const updatedSessions = [
        completed,
        ...get().pastSessions.filter((s) => s.id !== completed.id),
      ];

      set({
        activeSession: null,
        pastSessions: updatedSessions,
        currentStatus: "idle",
        currentReason: "Sesi fokus telah selesai dan disimpan.",
        assistantReply: "Istirahat sejenak sebelum sesi berikutnya.",
        continuousDistractedSeconds: 0,
        escalationStage: 0,
      });

      await setOverlayCursorInteractive(false);
      await broadcastSnapshot();
    },

    ingestWindowSample: async (sample) => {
      const prevWin = get().currentWindow;
      set({ currentWindow: sample });

      const active = get().activeSession;
      if (!active) {
        await broadcastSnapshot();
        return;
      }

      const isSameWindow =
        prevWin &&
        prevWin.appName === sample.appName &&
        prevWin.windowTitle === sample.windowTitle &&
        activeLogCursor !== null;

      if (isSameWindow) {
        return;
      }

      if (activeLogCursor) {
        await upsertActivityLog(activeLogCursor);
      }

      const evalId = ++evaluationCounter;
      set({ isEvaluatingAi: true });
      await broadcastSnapshot();

      const recentHistory = get()
        .activityLogs.slice(0, 4)
        .map((l) => `${l.appName}: ${l.windowTitle}`);

      const verdict = await runSmartContextFunnel({
        sample,
        sessionGoal: active.goalText,
        rules: get().rules,
        settings: get().settings,
        recentHistory,
      });

      if (evalId !== evaluationCounter) {
        return;
      }

      const newLog: ActivityLogEntry = {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sessionId: active.id,
        appName: sample.appName,
        windowTitle: sample.windowTitle,
        status: verdict.status,
        reason: verdict.reason,
        layerUsed: verdict.layerUsed,
        durationSeconds: 0,
        timestamp: Date.now(),
      };
      activeLogCursor = newLog;

      const nextDistractedSecs =
        verdict.status === "distracted"
          ? get().continuousDistractedSeconds
          : 0;
      const nextStage = computeEscalationStage(
        nextDistractedSecs,
        get().settings.gracePeriodSeconds
      );

      set((state) => {
        const nextTokens = verdict.tokenUsage
          ? {
              promptTokens:
                state.sessionTokenUsage.promptTokens +
                verdict.tokenUsage.promptTokens,
              completionTokens:
                state.sessionTokenUsage.completionTokens +
                verdict.tokenUsage.completionTokens,
              totalTokens:
                state.sessionTokenUsage.totalTokens +
                verdict.tokenUsage.totalTokens,
              requestCount: state.sessionTokenUsage.requestCount + 1,
            }
          : state.sessionTokenUsage;

        return {
          isEvaluatingAi: false,
          currentStatus: verdict.status,
          currentReason: verdict.reason,
          assistantReply: verdict.assistantReply,
          lastLayerUsed: verdict.layerUsed,
          continuousDistractedSeconds: nextDistractedSecs,
          escalationStage: nextStage,
          errorMessage: verdict.errorNotice ?? state.errorMessage,
          activityLogs: [newLog, ...state.activityLogs].slice(0, 50),
          sessionTokenUsage: nextTokens,
        };
      });

      await upsertActivityLog(newLog);
      await broadcastSnapshot();
    },

    tickOneSecond: async () => {
      const state = get();
      const active = state.activeSession;
      if (!active) return;

      // Clean expired temporary 15-min whitelists automatically
      const now = Date.now();
      const hasExpiredTemp = state.rules.some(
        (r) => r.isTemporary && r.expiresAt && r.expiresAt < now
      );
      if (hasExpiredTemp) {
        set({
          rules: state.rules.filter(
            (r) => !(r.isTemporary && r.expiresAt && r.expiresAt < now)
          ),
        });
      }

      let focusDelta = 0;
      let distractedDelta = 0;
      let pausedDelta = 0;
      let nextContinuousDistracted = state.continuousDistractedSeconds;

      if (state.currentStatus === "privacy_paused") {
        pausedDelta = 1;
        nextContinuousDistracted = 0;
      } else if (state.currentStatus === "distracted") {
        distractedDelta = 1;
        nextContinuousDistracted += 1;
      } else {
        focusDelta = 1;
        nextContinuousDistracted = 0;
      }

      const nextStage = computeEscalationStage(
        nextContinuousDistracted,
        state.settings.gracePeriodSeconds
      );

      const updatedSession: FocusSessionRecord = {
        ...active,
        focusSeconds: active.focusSeconds + focusDelta,
        distractedSeconds: active.distractedSeconds + distractedDelta,
        pausedSeconds: active.pausedSeconds + pausedDelta,
      };

      let updatedLogs = state.activityLogs;
      if (activeLogCursor) {
        activeLogCursor = {
          ...activeLogCursor,
          durationSeconds: activeLogCursor.durationSeconds + 1,
        };
        updatedLogs = state.activityLogs.map((l) =>
          l.id === activeLogCursor?.id ? activeLogCursor : l
        );
      }

      set({
        activeSession: updatedSession,
        continuousDistractedSeconds: nextContinuousDistracted,
        escalationStage: nextStage,
        activityLogs: updatedLogs,
      });

      const autoCloseLimit =
        Math.max(0, state.settings.gracePeriodSeconds) +
        Math.max(0, state.settings.autoCloseAfterSeconds);
      if (
        state.settings.enableAutoCloseStage3 &&
        nextContinuousDistracted >= autoCloseLimit &&
        state.currentWindow
      ) {
        const winKey = `${state.currentWindow.processId}:${state.currentWindow.appName}`;
        if (autoCloseAttemptedKey !== winKey) {
          autoCloseAttemptedKey = winKey;
          await get().closeCurrentDistractingApp();
        }
      } else if (nextContinuousDistracted < autoCloseLimit) {
        autoCloseAttemptedKey = null;
      }

      ticksSinceDbFlush += 1;
      if (ticksSinceDbFlush >= 30) {
        ticksSinceDbFlush = 0;
        await upsertSessionRecord(updatedSession);
        if (activeLogCursor) {
          await upsertActivityLog(activeLogCursor);
        }
      }

      await broadcastSnapshot();
    },

    addRule: async (pattern, ruleType) => {
      const clean = pattern.trim();
      if (!clean) return;
      const newRule: FilterRule = {
        id: `rule_${Date.now()}`,
        pattern: clean,
        ruleType,
      };
      await dbSaveRule(newRule);
      set((s) => ({ rules: [...s.rules, newRule] }));

      const win = get().currentWindow;
      if (win && get().activeSession) {
        activeLogCursor = null;
        await get().ingestWindowSample(win);
      }
    },

    removeRule: async (ruleId) => {
      await dbDeleteRule(ruleId);
      set((s) => ({ rules: s.rules.filter((r) => r.id !== ruleId) }));
    },

    whitelistCurrentWindow15Min: async () => {
      const win = get().currentWindow;
      const pattern = win
        ? win.windowTitle.trim() || win.appName.trim()
        : "Aktivitas Saat Ini";
      const tempRule: FilterRule = {
        id: `temp_${Date.now()}`,
        pattern,
        ruleType: "whitelist",
        isTemporary: true,
        expiresAt: Date.now() + 15 * 60 * 1000,
      };
      set((s) => ({
        rules: [tempRule, ...s.rules],
        currentStatus: "focused",
        currentReason: `Diizinkan sementara 15 menit sebagai bagian kerja (${pattern}).`,
        assistantReply: "Dicatat sebagai referensi kerja selama 15 menit.",
        continuousDistractedSeconds: 0,
        escalationStage: 0,
      }));
      if (win && get().activeSession) {
        activeLogCursor = null;
        await get().ingestWindowSample(win);
      } else {
        await broadcastSnapshot();
      }
    },

    acknowledgeReturnToWork: async () => {
      set({
        continuousDistractedSeconds: 0,
        escalationStage: 0,
        assistantReply: "Siap, mari lanjutkan target sesi ini.",
      });
      await broadcastSnapshot();
    },

    closeCurrentDistractingApp: async () => {
      const win = get().currentWindow;
      if (!win) return;
      try {
        const resultMsg = await closeDistractingAppOnOs(
          win.processId,
          win.appName
        );
        set({
          continuousDistractedSeconds: 0,
          escalationStage: 0,
          currentStatus: "focused",
          currentReason: resultMsg,
          assistantReply: resultMsg,
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal menutup aplikasi pengganggu.";
        set({ errorMessage: msg });
      }
      await setOverlayCursorInteractive(false);
      await broadcastSnapshot();
    },

    updateSettings: async (next) => {
      await saveAiSettings(next);
      set({ settings: next });
      await broadcastSnapshot();
    },

    fastForwardDistractionForTest: (seconds) => {
      const state = get();
      const stage = computeEscalationStage(
        seconds,
        state.settings.gracePeriodSeconds
      );
      set({
        currentStatus: "distracted",
        continuousDistractedSeconds: seconds,
        escalationStage: stage,
        currentReason:
          "Simulasi eskalasi distraksi aktif untuk menguji intervensi asisten.",
        assistantReply: state.activeSession
          ? `Sudah ${Math.floor(seconds / 60)} menit di luar target "${
              state.activeSession.goalText
            }". Mau kembali ke alur kerja?`
          : "Simulasi intervensi asisten sedang diuji.",
      });
      void broadcastSnapshot();
    },

    sendOverlayAction: async (cmd) => {
      await emitCrossWindow("lensa-fokus-overlay-cmd", cmd);
    },
  };
});
