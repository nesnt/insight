import { create } from "zustand";
import type {
  AggregatedLogEntry,
  AppSettings,
  EscalationStage,
  FunnelCacheEntry,
  FunnelDecision,
  PomodoroPhase,
  RuleCategory,
  RuleItem,
  SessionRecord,
  SettingsSubTab,
  TabId,
  TempAllowEntry,
  ThemeMode,
  TokenUsage,
  WindowSample,
  WorkSession,
} from "../types/lensa";
import {
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_TARGET,
  INITIAL_AGGREGATED_LOGS,
  INITIAL_SAVED_SESSIONS,
  INITIAL_WORK_SESSIONS,
  SIMULATOR_WINDOWS,
} from "../data/seed";
import {
  buildWindowKey,
  computeEscalationState,
  EscalationComputation,
  evaluateWindowContext,
  mapOsWindowToSample,
  TEMP_ALLOW_TTL_MS,
  upsertAggregatedLog,
} from "../engine/funnel";
import {
  addTaskToSession,
  createWorkSession,
  deleteTaskFromSession,
  deleteWorkSession,
  getActiveWorkSession,
  setCurrentTaskInSession,
  toggleTaskInSession,
  updateWorkSessionTitle,
} from "../engine/sessions";
import {
  clearPersistentFunnelCache,
  deleteRuleById,
  deleteSavedSessionRecord,
  insertSavedSessionRecord,
  loadActiveWorkSessionId,
  loadAggregatedLogs,
  loadAppSettings,
  loadPersistentFunnelCache,
  loadRules,
  loadSavedSessionRecords,
  loadThemePreference,
  loadTokenUsage,
  loadWorkSessions,
  saveActiveWorkSessionId,
  saveAggregatedLogs,
  saveAppSettings,
  saveThemePreference,
  saveTokenUsage,
  saveWorkSessions,
  upsertRule,
} from "../services/db";
import { evaluateWindowWithBackendFunnel } from "../services/funnel";
import {
  closeDistractingAppOnOs,
  emitCrossWindow,
  focusMainDashboardWindow,
  getActiveWindowFromOs,
  isTauriRuntime,
  listenCrossWindow,
  setOverlayCursorInteractive,
} from "../services/tauriBridge";
import type { ActiveWindowSample } from "../types";

export interface SyncedOverlaySnapshot {
  theme: ThemeMode;
  target: string;
  activeWindow: WindowSample;
  decision: FunnelDecision;
  escalation: EscalationComputation;
  pomodoroPhase: PomodoroPhase;
  pomodoroRemainingSec: number;
  enableStage3Border: boolean;
  enableStage3AutoClose: boolean;
  stageOverride: EscalationStage | null;
  overlayVisible: boolean;
}

type OverlayCommand =
  | { type: "return_to_work" }
  | { type: "allow_15m" }
  | { type: "close_app" }
  | { type: "dismiss_card" }
  | { type: "open_dashboard" }
  | { type: "request_snapshot" };

function getNowHHMM(): string {
  const d = new Date();
  return `${d.getHours().toString().padStart(2, "0")}:${d
    .getMinutes()
    .toString()
    .padStart(2, "0")}`;
}

export function getPhaseDurationSec(
  phase: PomodoroPhase,
  settings: AppSettings
): number {
  if (phase === "focus") return Math.max(1, settings.pomodoroFocusMin) * 60;
  if (phase === "short_break") return Math.max(1, settings.pomodoroShortBreakMin) * 60;
  return Math.max(1, settings.pomodoroLongBreakMin) * 60;
}

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

const funnelCacheMap = new Map<string, FunnelCacheEntry>();
const seenVisualHashesSet = new Set<string>();
let evaluationSeq = 0;
let ticksSinceLogFlush = 0;
let autoCloseAttemptKey: string | null = null;

export interface SessionStoreState {
  isHydrated: boolean;
  theme: ThemeMode;
  rules: RuleItem[];
  settings: AppSettings;
  sessions: SessionRecord[];
  workSessions: WorkSession[];
  activeSessionId: string;

  activeTab: TabId;
  settingsSubTab: SettingsSubTab;
  mobileMenuOpen: boolean;
  homeFullscreen: boolean;
  overlayVisible: boolean;
  lastActionNotice: string | null;

  pomodoroPhase: PomodoroPhase;
  pomodoroRunning: boolean;
  pomodoroRemainingSec: number;
  completedCycles: number;
  sessionStartClock: string;

  focusSec: number;
  distractedSec: number;
  privacySec: number;
  distractedStreakSec: number;

  activeWindow: WindowSample;
  decision: FunnelDecision;
  logs: AggregatedLogEntry[];
  tempAllows: TempAllowEntry[];
  stageOverride: EscalationStage | null;
  syncedEscalation: EscalationComputation | null;
  isEvaluatingAi: boolean;
  tokenUsage: TokenUsage;

  hydrate: (role: "main" | "overlay") => Promise<() => void>;
  setTheme: (theme: ThemeMode) => void;
  setActiveTab: (tab: TabId) => void;
  setSettingsSubTab: (subTab: SettingsSubTab) => void;
  setMobileMenuOpen: (open: boolean) => void;
  setHomeFullscreen: (fullscreen: boolean) => void;
  toggleOverlayVisible: () => void;

  applyTarget: (nextTarget: string) => void;
  selectActiveSession: (sessionId: string) => void;
  createNewWorkSession: (input: {
    title: string;
    description: string;
    initialTaskTitle?: string;
  }) => string;
  removeWorkSession: (sessionId: string) => void;
  addTaskToWorkSession: (sessionId: string, title: string) => void;
  toggleTaskInWorkSession: (sessionId: string, taskId: string) => void;
  setCurrentTaskInWorkSession: (sessionId: string, taskId: string) => void;
  deleteTaskInWorkSession: (sessionId: string, taskId: string) => void;

  togglePomodoro: () => void;
  advancePomodoroPhase: () => void;
  resetPomodoroPhase: () => void;
  selectPomodoroPhase: (phase: PomodoroPhase) => void;

  ingestWindowSample: (
    sample: WindowSample,
    opts?: { isWindowSwitch?: boolean }
  ) => Promise<void>;
  simulateEscalation: (stage: EscalationStage | null) => void;
  returnToWork: () => void;
  allowCurrentWindow15Min: () => void;
  closeDistractingApp: () => Promise<void>;
  dismissOverlayCard: () => void;

  addRule: (category: RuleCategory, pattern: string, note: string) => void;
  moveRule: (id: string, targetCategory: RuleCategory) => void;
  deleteRule: (id: string) => void;

  saveCurrentSessionToHistory: () => void;
  deleteSavedSession: (id: string) => void;

  updateSettings: (partial: Partial<AppSettings>) => void;
  resetTokenUsage: () => void;
  revokeTempAllow: (key: string) => void;
  clearAllTempAllows: () => void;

  tickOneSecond: () => Promise<void>;
  sendOverlayCommand: (cmd: OverlayCommand) => Promise<void>;
}

export function getDerivedActiveTarget(
  workSessions: WorkSession[],
  activeSessionId: string
): string {
  return getActiveWorkSession(workSessions, activeSessionId)?.title ?? DEFAULT_TARGET;
}

export function getDerivedEscalation(state: {
  decision: FunnelDecision;
  distractedStreakSec: number;
  settings: AppSettings;
  activeWindow: WindowSample;
  pomodoroPhase: PomodoroPhase;
}): EscalationComputation {
  return computeEscalationState({
    classification: state.decision.classification,
    distractedStreakSec: state.distractedStreakSec,
    gracePeriodSec: state.settings.gracePeriodSec,
    autoCloseDelaySec: state.settings.autoCloseDelaySec,
    enableStage3AutoClose: state.settings.enableStage3AutoClose,
    processName: state.activeWindow.processName,
    processId: state.activeWindow.processId,
    pomodoroPhase: state.pomodoroPhase,
  });
}

export const useSessionStore = create<SessionStoreState>((set, get) => {
  const initialTauri = isTauriRuntime();
  const initialDecision = evaluateWindowContext({
    target: INITIAL_WORK_SESSIONS[0].title,
    windowSample: SIMULATOR_WINDOWS[0],
    rules: DEFAULT_RULES,
    cache: funnelCacheMap,
    tempAllows: [],
    recentHistoryTitles: INITIAL_AGGREGATED_LOGS.slice(0, 4).map((l) => l.windowTitle),
    settings: DEFAULT_SETTINGS,
    pomodoroPhase: "focus",
    seenVisualHashes: seenVisualHashesSet,
  });

  const broadcastOverlaySnapshot = async () => {
    const s = get();
    const target = getDerivedActiveTarget(s.workSessions, s.activeSessionId);
    const escalation = getDerivedEscalation(s);
    const snap: SyncedOverlaySnapshot = {
      theme: s.theme,
      target,
      activeWindow: s.activeWindow,
      decision: s.decision,
      escalation,
      pomodoroPhase: s.pomodoroPhase,
      pomodoroRemainingSec: s.pomodoroRemainingSec,
      enableStage3Border: s.settings.enableStage3Border,
      enableStage3AutoClose: s.settings.enableStage3AutoClose,
      stageOverride: s.stageOverride,
      overlayVisible: s.overlayVisible,
    };
    await emitCrossWindow("lensa-fokus-snapshot", snap);
  };

  const reevaluateCurrentWindow = () => {
    const s = get();
    void s.ingestWindowSample(s.activeWindow, { isWindowSwitch: false });
  };

  return {
    isHydrated: false,
    theme: "light",
    rules: DEFAULT_RULES,
    settings: DEFAULT_SETTINGS,
    sessions: initialTauri ? [] : INITIAL_SAVED_SESSIONS,
    workSessions: INITIAL_WORK_SESSIONS,
    activeSessionId: INITIAL_WORK_SESSIONS[0].id,

    activeTab: "home",
    settingsSubTab: "ai",
    mobileMenuOpen: false,
    homeFullscreen: false,
    overlayVisible: true,
    lastActionNotice: null,

    pomodoroPhase: "focus",
    pomodoroRunning: true,
    pomodoroRemainingSec: DEFAULT_SETTINGS.pomodoroFocusMin * 60,
    completedCycles: initialTauri ? 0 : 1,
    sessionStartClock: getNowHHMM(),

    focusSec: initialTauri ? 0 : 1870,
    distractedSec: initialTauri ? 0 : 185,
    privacySec: initialTauri ? 0 : 95,
    distractedStreakSec: 0,

    activeWindow: SIMULATOR_WINDOWS[0],
    decision: initialDecision,
    logs: initialTauri ? [] : INITIAL_AGGREGATED_LOGS,
    tempAllows: [],
    stageOverride: null,
    syncedEscalation: null,
    isEvaluatingAi: false,
    tokenUsage: initialTauri
      ? { inputTokens: 0, outputTokens: 0, totalTokens: 0, aiCalls: 0 }
      : { inputTokens: 336, outputTokens: 84, totalTokens: 420, aiCalls: 2 },

    hydrate: async (role) => {
      const cleanups: Array<() => void> = [];

      try {
        const [
          theme,
          settings,
          rules,
          workSessions,
          activeSessionId,
          savedSessions,
          logs,
          tokenUsage,
          persistentCache,
        ] = await Promise.all([
          loadThemePreference(),
          loadAppSettings(),
          loadRules(),
          loadWorkSessions(),
          loadActiveWorkSessionId(),
          loadSavedSessionRecords(),
          loadAggregatedLogs(),
          loadTokenUsage(),
          loadPersistentFunnelCache(),
        ]);

        funnelCacheMap.clear();
        for (const [k, v] of persistentCache.entries()) {
          funnelCacheMap.set(k, v);
        }

        applyThemeToDom(theme);

        const activeWs = getActiveWorkSession(workSessions, activeSessionId);
        const target = activeWs?.title ?? DEFAULT_TARGET;
        const initialEval = evaluateWindowContext({
          target,
          windowSample: SIMULATOR_WINDOWS[0],
          rules,
          cache: funnelCacheMap,
          tempAllows: [],
          recentHistoryTitles: logs.slice(0, 4).map((l) => l.windowTitle),
          settings,
          pomodoroPhase: "focus",
          seenVisualHashes: seenVisualHashesSet,
        });

        set({
          isHydrated: true,
          theme,
          settings,
          rules,
          workSessions,
          activeSessionId: activeWs?.id ?? activeSessionId,
          sessions: savedSessions,
          logs,
          tokenUsage,
          pomodoroRemainingSec: getPhaseDurationSec("focus", settings),
          decision: initialEval,
        });

        if (role === "overlay") {
          let prevInteractive = false;
          const unlistenSnap = await listenCrossWindow<SyncedOverlaySnapshot>(
            "lensa-fokus-snapshot",
            (snap) => {
              applyThemeToDom(snap.theme);
              const effectiveStage = snap.stageOverride ?? snap.escalation.stage;
              const needsInteractive =
                effectiveStage === "stage2" || effectiveStage === "stage3";

              set({
                theme: snap.theme,
                activeWindow: snap.activeWindow,
                decision: snap.decision,
                syncedEscalation: snap.escalation,
                pomodoroPhase: snap.pomodoroPhase,
                pomodoroRemainingSec: snap.pomodoroRemainingSec,
                stageOverride: snap.stageOverride,
                overlayVisible: snap.overlayVisible,
                settings: {
                  ...get().settings,
                  enableStage3Border: snap.enableStage3Border,
                  enableStage3AutoClose: snap.enableStage3AutoClose,
                },
                workSessions: [
                  {
                    id: "synced-active",
                    title: snap.target,
                    description: "",
                    tasks: [],
                    createdAt: "",
                  },
                ],
                activeSessionId: "synced-active",
              });

              if (needsInteractive !== prevInteractive) {
                prevInteractive = needsInteractive;
                void setOverlayCursorInteractive(needsInteractive);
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
                void broadcastOverlaySnapshot();
              } else if (cmd.type === "return_to_work") {
                get().returnToWork();
              } else if (cmd.type === "allow_15m") {
                get().allowCurrentWindow15Min();
              } else if (cmd.type === "close_app") {
                void get().closeDistractingApp();
              } else if (cmd.type === "dismiss_card") {
                get().dismissOverlayCard();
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
                const sample = mapOsWindowToSample(ev.payload);
                void get().ingestWindowSample(sample, { isWindowSwitch: true });
              }
            );
            cleanups.push(unlistenWin);

            const initialOsWin = await getActiveWindowFromOs();
            if (initialOsWin) {
              const sample = mapOsWindowToSample(initialOsWin);
              void get().ingestWindowSample(sample, { isWindowSwitch: true });
            }
          }

          const timerId = window.setInterval(() => {
            void get().tickOneSecond();
          }, 1000);
          cleanups.push(() => window.clearInterval(timerId));

          await broadcastOverlaySnapshot();
        }
      } catch {
        set({ isHydrated: true });
      }

      return () => {
        for (const fn of cleanups) fn();
      };
    },

    setTheme: (theme) => {
      applyThemeToDom(theme);
      set({ theme });
      void saveThemePreference(theme);
      void broadcastOverlaySnapshot();
    },

    setActiveTab: (activeTab) => set({ activeTab }),
    setSettingsSubTab: (settingsSubTab) => set({ settingsSubTab }),
    setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
    setHomeFullscreen: (homeFullscreen) => set({ homeFullscreen }),
    toggleOverlayVisible: () => {
      set((s) => ({ overlayVisible: !s.overlayVisible }));
      void broadcastOverlaySnapshot();
    },

    applyTarget: (nextTarget) => {
      const cleaned = nextTarget.trim();
      if (!cleaned) return;
      const s = get();
      const active = getActiveWorkSession(s.workSessions, s.activeSessionId);
      let nextSessions: WorkSession[];
      let nextActiveId = s.activeSessionId;

      if (active) {
        nextSessions = updateWorkSessionTitle(s.workSessions, active.id, cleaned);
      } else {
        const id = `ws-${Date.now()}`;
        const created = createWorkSession(s.workSessions, {
          id,
          title: cleaned,
          description: "Sesi kerja fokus yang dibuat dari halaman Home.",
          createdAt: new Date().toISOString(),
        });
        nextSessions = created.sessions;
        nextActiveId = id;
      }

      funnelCacheMap.clear();
      void clearPersistentFunnelCache();
      set({
        workSessions: nextSessions,
        activeSessionId: nextActiveId,
        lastActionNotice: `Target sesi kerja diperbarui: "${cleaned}".`,
      });
      void saveWorkSessions(nextSessions);
      void saveActiveWorkSessionId(nextActiveId);
      reevaluateCurrentWindow();
    },

    selectActiveSession: (sessionId) => {
      const s = get();
      const chosen = s.workSessions.find((item) => item.id === sessionId);
      if (!chosen) return;
      funnelCacheMap.clear();
      set({
        activeSessionId: sessionId,
        lastActionNotice: `Sesi aktif beralih ke "${chosen.title}".`,
      });
      void saveActiveWorkSessionId(sessionId);
      reevaluateCurrentWindow();
    },

    createNewWorkSession: (input) => {
      const newId = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const s = get();
      const { sessions: nextList } = createWorkSession(s.workSessions, {
        id: newId,
        title: input.title,
        description: input.description,
        initialTaskTitle: input.initialTaskTitle,
        createdAt: new Date().toISOString(),
      });
      const nextActiveId =
        s.workSessions.length === 0 ? newId : s.activeSessionId;

      set({
        workSessions: nextList,
        activeSessionId: nextActiveId,
      });
      void saveWorkSessions(nextList);
      if (nextActiveId !== s.activeSessionId) {
        void saveActiveWorkSessionId(nextActiveId);
      }
      return newId;
    },

    removeWorkSession: (sessionId) => {
      const s = get();
      const { sessions: nextList, nextActiveSessionId } = deleteWorkSession(
        s.workSessions,
        sessionId,
        s.activeSessionId
      );
      funnelCacheMap.clear();
      set({
        workSessions: nextList,
        activeSessionId: nextActiveSessionId,
      });
      void saveWorkSessions(nextList);
      void saveActiveWorkSessionId(nextActiveSessionId);
      reevaluateCurrentWindow();
    },

    addTaskToWorkSession: (sessionId, title) => {
      const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nextList = addTaskToSession(get().workSessions, sessionId, taskId, title);
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
    },

    toggleTaskInWorkSession: (sessionId, taskId) => {
      const nextList = toggleTaskInSession(get().workSessions, sessionId, taskId);
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
    },

    setCurrentTaskInWorkSession: (sessionId, taskId) => {
      const nextList = setCurrentTaskInSession(
        get().workSessions,
        sessionId,
        taskId
      );
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
    },

    deleteTaskInWorkSession: (sessionId, taskId) => {
      const nextList = deleteTaskFromSession(
        get().workSessions,
        sessionId,
        taskId
      );
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
    },

    togglePomodoro: () => {
      set((s) => ({ pomodoroRunning: !s.pomodoroRunning }));
      void broadcastOverlaySnapshot();
    },

    advancePomodoroPhase: () => {
      const s = get();
      if (s.pomodoroPhase === "focus") {
        const nextCycles = s.completedCycles + 1;
        const isLong =
          nextCycles % Math.max(1, s.settings.pomodoroCyclesBeforeLongBreak) === 0;
        const nextPhase: PomodoroPhase = isLong ? "long_break" : "short_break";
        set({
          completedCycles: nextCycles,
          pomodoroPhase: nextPhase,
          pomodoroRemainingSec: getPhaseDurationSec(nextPhase, s.settings),
          stageOverride: null,
          distractedStreakSec: 0,
          lastActionNotice: isLong
            ? "Istirahat panjang: sensor & AI dijeda."
            : "Istirahat pendek: sensor & AI dijeda.",
        });
      } else {
        set({
          pomodoroPhase: "focus",
          pomodoroRemainingSec: getPhaseDurationSec("focus", s.settings),
          stageOverride: null,
          distractedStreakSec: 0,
          lastActionNotice: "Kembali ke fase fokus.",
        });
      }
      reevaluateCurrentWindow();
    },

    resetPomodoroPhase: () => {
      const s = get();
      set({
        pomodoroRemainingSec: getPhaseDurationSec(s.pomodoroPhase, s.settings),
      });
      void broadcastOverlaySnapshot();
    },

    selectPomodoroPhase: (phase) => {
      const s = get();
      autoCloseAttemptKey = null;
      set({
        pomodoroPhase: phase,
        pomodoroRemainingSec: getPhaseDurationSec(phase, s.settings),
        stageOverride: null,
        distractedStreakSec: 0,
      });
      reevaluateCurrentWindow();
    },

    ingestWindowSample: async (nextSample, opts) => {
      const isSwitch = Boolean(opts?.isWindowSwitch);
      const s = get();

      if (isSwitch) {
        const sameAsCurrent =
          s.activeWindow.appName === nextSample.appName &&
          s.activeWindow.windowTitle === nextSample.windowTitle &&
          s.logs.length > 0 &&
          !opts;
        if (sameAsCurrent) return;
      }

      const seq = ++evaluationSeq;
      const target = getDerivedActiveTarget(s.workSessions, s.activeSessionId);

      if (isSwitch) {
        autoCloseAttemptKey = null;
        set({
          activeWindow: nextSample,
          distractedStreakSec: 0,
          stageOverride: null,
          lastActionNotice: null,
        });
      } else {
        set({ activeWindow: nextSample });
      }

      const canCallLiveAi =
        !s.settings.useLocalHeuristicFallback &&
        (s.settings.aiProvider === "ollama" || Boolean(s.settings.apiKey.trim()));

      if (canCallLiveAi) {
        set({ isEvaluatingAi: true });
      }

      const result = await evaluateWindowWithBackendFunnel({
        target,
        windowSample: nextSample,
        rules: get().rules,
        cache: funnelCacheMap,
        tempAllows: get().tempAllows,
        recentHistoryTitles: get()
          .logs.slice(0, 4)
          .map((l) => l.windowTitle),
        settings: get().settings,
        pomodoroPhase: get().pomodoroPhase,
        seenVisualHashes: seenVisualHashesSet,
      });

      if (seq !== evaluationSeq) return;

      set((prev) => {
        let nextTokenUsage = prev.tokenUsage;
        if (result.usedAI) {
          nextTokenUsage = {
            inputTokens: prev.tokenUsage.inputTokens + result.inputTokens,
            outputTokens: prev.tokenUsage.outputTokens + result.outputTokens,
            totalTokens:
              prev.tokenUsage.totalTokens +
              result.inputTokens +
              result.outputTokens,
            aiCalls: prev.tokenUsage.aiCalls + 1,
          };
          void saveTokenUsage(nextTokenUsage);
        }

        let nextLogs = prev.logs;
        if (isSwitch) {
          nextLogs = upsertAggregatedLog(
            prev.logs,
            nextSample,
            result,
            2,
            getNowHHMM(),
            true
          );
          void saveAggregatedLogs(nextLogs);
        }

        return {
          isEvaluatingAi: false,
          decision: result,
          tokenUsage: nextTokenUsage,
          logs: nextLogs,
          distractedStreakSec:
            result.classification === "distraction"
              ? prev.distractedStreakSec
              : 0,
        };
      });

      await broadcastOverlaySnapshot();
    },

    simulateEscalation: (stage) => {
      const s = get();
      if (stage !== null) {
        set({ overlayVisible: true, stageOverride: stage });
        if (s.decision.classification !== "distraction" && stage !== "none") {
          const ytShorts = SIMULATOR_WINDOWS.find((w) => w.id === "sim-yt-shorts")!;
          const target = getDerivedActiveTarget(s.workSessions, s.activeSessionId);
          const simDecision = evaluateWindowContext({
            target,
            windowSample: ytShorts,
            rules: s.rules,
            cache: funnelCacheMap,
            tempAllows: s.tempAllows,
            recentHistoryTitles: s.logs.slice(0, 4).map((l) => l.windowTitle),
            settings: s.settings,
            pomodoroPhase: s.pomodoroPhase,
            seenVisualHashes: seenVisualHashesSet,
          });
          const nextLogs = upsertAggregatedLog(
            s.logs,
            ytShorts,
            simDecision,
            2,
            getNowHHMM(),
            true
          );
          set({
            activeWindow: ytShorts,
            decision: simDecision,
            logs: nextLogs,
            stageOverride: stage,
          });
        }

        const { gracePeriodSec, autoCloseDelaySec } = get().settings;
        if (stage === "grace") {
          set({
            distractedStreakSec: Math.max(1, Math.floor(gracePeriodSec / 2)),
          });
        } else if (stage === "stage1") {
          set({ distractedStreakSec: gracePeriodSec + 30 });
        } else if (stage === "stage2") {
          set({ distractedStreakSec: gracePeriodSec + 195 });
        } else if (stage === "stage3") {
          const targetStreak = Math.max(
            gracePeriodSec + 300,
            gracePeriodSec + Math.max(0, autoCloseDelaySec - 12)
          );
          const safePreviewStreak =
            autoCloseDelaySec > 12
              ? gracePeriodSec + autoCloseDelaySec - 12
              : gracePeriodSec + Math.max(0, autoCloseDelaySec - 1);
          set({
            distractedStreakSec: Math.min(targetStreak, safePreviewStreak),
          });
        }
      } else {
        set({ stageOverride: null, distractedStreakSec: 0 });
      }
      void broadcastOverlaySnapshot();
    },

    returnToWork: () => {
      if (!isTauriRuntime()) {
        const workWindow = SIMULATOR_WINDOWS[0];
        set({
          stageOverride: null,
          distractedStreakSec: 0,
        });
        void get().ingestWindowSample(workWindow, { isWindowSwitch: true });
        set({
          lastActionNotice:
            "Eskalasi direset. Kembali fokus pada target kerja Anda.",
        });
      } else {
        set({
          stageOverride: null,
          distractedStreakSec: 0,
          lastActionNotice:
            "Eskalasi direset. Kembali fokus pada target kerja Anda.",
        });
        void setOverlayCursorInteractive(false);
        void broadcastOverlaySnapshot();
      }
    },

    allowCurrentWindow15Min: () => {
      const s = get();
      const winKey = buildWindowKey(
        s.activeWindow.appName,
        s.activeWindow.windowTitle
      );
      const expiresAtMs = Date.now() + TEMP_ALLOW_TTL_MS;
      const nextAllows: TempAllowEntry[] = [
        ...s.tempAllows.filter((entry) => entry.key !== winKey),
        {
          key: winKey,
          appName: s.activeWindow.appName,
          windowTitle: s.activeWindow.windowTitle,
          expiresAtMs,
        },
      ];
      set({
        tempAllows: nextAllows,
        stageOverride: null,
        distractedStreakSec: 0,
        lastActionNotice: `"${s.activeWindow.appName}" diizinkan sebagai bagian dari kerja selama 15 menit.`,
      });
      void setOverlayCursorInteractive(false);
      reevaluateCurrentWindow();
    },

    closeDistractingApp: async () => {
      const s = get();
      const escalation = getDerivedEscalation(s);
      if (escalation.protectedFromClose) {
        set({
          lastActionNotice: `Proses sistem Windows (${s.activeWindow.processName}) dilindungi dan tidak pernah ditutup.`,
        });
        return;
      }

      const closedName = s.activeWindow.appName;
      if (isTauriRuntime() && s.activeWindow.processId) {
        try {
          const msg = await closeDistractingAppOnOs(
            s.activeWindow.processId,
            s.activeWindow.appName
          );
          set({
            stageOverride: null,
            distractedStreakSec: 0,
            lastActionNotice: msg,
          });
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : `Gagal menutup aplikasi "${closedName}".`;
          set({ lastActionNotice: msg });
        }
        await setOverlayCursorInteractive(false);
        await broadcastOverlaySnapshot();
        return;
      }

      const workWindow = SIMULATOR_WINDOWS[0];
      set({ stageOverride: null, distractedStreakSec: 0 });
      await get().ingestWindowSample(workWindow, { isWindowSwitch: true });
      set({
        lastActionNotice: `Aplikasi "${closedName}" ditutup langsung dari Floating Overlay.`,
      });
    },

    dismissOverlayCard: () => {
      set({
        stageOverride: null,
        distractedStreakSec: 0,
      });
      void setOverlayCursorInteractive(false);
      void broadcastOverlaySnapshot();
    },

    addRule: (category, pattern, note) => {
      const newRule: RuleItem = {
        id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category,
        pattern,
        note: note || undefined,
        createdAt: new Date().toISOString(),
      };
      funnelCacheMap.clear();
      void clearPersistentFunnelCache();
      set((s) => ({ rules: [newRule, ...s.rules] }));
      void upsertRule(newRule);
      reevaluateCurrentWindow();
    },

    moveRule: (id, targetCategory) => {
      const s = get();
      const targetRule = s.rules.find((item) => item.id === id);
      if (!targetRule) return;
      const updatedRule: RuleItem = { ...targetRule, category: targetCategory };
      funnelCacheMap.clear();
      void clearPersistentFunnelCache();
      set({
        rules: s.rules.map((item) => (item.id === id ? updatedRule : item)),
      });
      void upsertRule(updatedRule);
      reevaluateCurrentWindow();
    },

    deleteRule: (id) => {
      funnelCacheMap.clear();
      void clearPersistentFunnelCache();
      set((s) => ({ rules: s.rules.filter((item) => item.id !== id) }));
      void deleteRuleById(id);
      reevaluateCurrentWindow();
    },

    saveCurrentSessionToHistory: () => {
      const s = get();
      const activeWs = getActiveWorkSession(s.workSessions, s.activeSessionId);
      const target = activeWs?.title ?? DEFAULT_TARGET;
      const tasks = activeWs?.tasks ?? [];
      const completedTasksCount = tasks.filter((t) => t.completed).length;

      const distractorMap = new Map<string, number>();
      for (const log of s.logs) {
        if (log.classification === "distraction" && log.durationSec > 0) {
          const label = log.windowTitle.toLowerCase().includes("youtube shorts")
            ? "YouTube Shorts"
            : log.appName;
          distractorMap.set(
            label,
            (distractorMap.get(label) ?? 0) + log.durationSec
          );
        }
      }

      const newRecord: SessionRecord = {
        id: `sess-${Date.now()}`,
        target,
        description: activeWs?.description || undefined,
        startedAt: s.sessionStartClock,
        endedAt: getNowHHMM(),
        focusSec: s.focusSec,
        distractedSec: s.distractedSec,
        privacySec: s.privacySec,
        completedCycles: Math.max(1, s.completedCycles),
        completedTasks: completedTasksCount,
        totalTasks: tasks.length,
        topDistractors: Array.from(distractorMap.entries())
          .map(([appName, durationSec]) => ({ appName, durationSec }))
          .sort((a, b) => b.durationSec - a.durationSec)
          .slice(0, 3),
      };

      set({
        sessions: [newRecord, ...s.sessions],
        focusSec: 0,
        distractedSec: 0,
        privacySec: 0,
        distractedStreakSec: 0,
        sessionStartClock: getNowHHMM(),
        lastActionNotice: `Sesi "${target}" berhasil disimpan ke Ringkasan Harian.`,
        activeTab: "summary",
      });
      void insertSavedSessionRecord(newRecord);
      void saveAggregatedLogs(s.logs);
      void broadcastOverlaySnapshot();
    },

    deleteSavedSession: (id) => {
      set((s) => ({ sessions: s.sessions.filter((item) => item.id !== id) }));
      void deleteSavedSessionRecord(id);
    },

    updateSettings: (partial) => {
      const s = get();
      const next: AppSettings = { ...s.settings, ...partial };
      let nextRemaining = s.pomodoroRemainingSec;

      if (
        (s.pomodoroPhase === "focus" && partial.pomodoroFocusMin !== undefined) ||
        (s.pomodoroPhase === "short_break" &&
          partial.pomodoroShortBreakMin !== undefined) ||
        (s.pomodoroPhase === "long_break" &&
          partial.pomodoroLongBreakMin !== undefined)
      ) {
        nextRemaining = getPhaseDurationSec(s.pomodoroPhase, next);
      }

      set({
        settings: next,
        pomodoroRemainingSec: nextRemaining,
      });
      void saveAppSettings(next);

      if (
        partial.enableLayer3Visual !== undefined ||
        partial.useLocalHeuristicFallback !== undefined ||
        partial.aiProvider !== undefined ||
        partial.aiModel !== undefined
      ) {
        reevaluateCurrentWindow();
      } else {
        void broadcastOverlaySnapshot();
      }
    },

    resetTokenUsage: () => {
      const zero: TokenUsage = {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        aiCalls: 0,
      };
      set({ tokenUsage: zero });
      void saveTokenUsage(zero);
    },

    revokeTempAllow: (key) => {
      set((s) => ({
        tempAllows: s.tempAllows.filter((item) => item.key !== key),
      }));
      reevaluateCurrentWindow();
    },

    clearAllTempAllows: () => {
      set({ tempAllows: [] });
      reevaluateCurrentWindow();
    },

    tickOneSecond: async () => {
      const s = get();
      if (!s.pomodoroRunning) return;

      // Clean expired temporary 15-minute allows
      const now = Date.now();
      if (s.tempAllows.some((entry) => entry.expiresAtMs <= now)) {
        set({
          tempAllows: s.tempAllows.filter((entry) => entry.expiresAtMs > now),
        });
        reevaluateCurrentWindow();
      }

      if (s.pomodoroRemainingSec <= 1) {
        get().advancePomodoroPhase();
        return;
      }

      let nextFocus = s.focusSec;
      let nextDistracted = s.distractedSec;
      let nextPrivacy = s.privacySec;
      let nextStreak = s.distractedStreakSec;

      if (s.decision.classification === "privacy") {
        nextPrivacy += 1;
      } else if (s.pomodoroPhase === "focus") {
        if (s.decision.classification === "focus") {
          nextFocus += 1;
        } else if (s.decision.classification === "distraction") {
          nextDistracted += 1;
          nextStreak += 1;
        }
      }

      const nextLogs = upsertAggregatedLog(
        s.logs,
        s.activeWindow,
        s.decision,
        1,
        getNowHHMM(),
        false
      );

      set({
        pomodoroRemainingSec: s.pomodoroRemainingSec - 1,
        focusSec: nextFocus,
        distractedSec: nextDistracted,
        privacySec: nextPrivacy,
        distractedStreakSec: nextStreak,
        logs: nextLogs,
      });

      const updatedState = get();
      const escalation = getDerivedEscalation(updatedState);

      if (escalation.shouldAutoClose) {
        const key = `${updatedState.activeWindow.processId ?? 0}:${updatedState.activeWindow.appName}`;
        if (autoCloseAttemptKey !== key) {
          autoCloseAttemptKey = key;
          const closedApp = updatedState.activeWindow.appName;
          await get().closeDistractingApp();
          set({
            lastActionNotice: `Auto-Close Tahap 3 menutup "${closedApp}" setelah melewati Masa Toleransi + Batas Waktu Auto-Close.`,
          });
        }
      } else {
        autoCloseAttemptKey = null;
      }

      ticksSinceLogFlush += 1;
      if (ticksSinceLogFlush >= 15) {
        ticksSinceLogFlush = 0;
        void saveAggregatedLogs(get().logs);
      }

      await broadcastOverlaySnapshot();
    },

    sendOverlayCommand: async (cmd) => {
      await emitCrossWindow("lensa-fokus-overlay-cmd", cmd);
    },
  };
});
