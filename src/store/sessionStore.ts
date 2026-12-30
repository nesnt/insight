import { create } from "zustand";
import type {
  AggregatedLogEntry,
  AppSettings,
  EscalationStage,
  FunnelCacheEntry,
  FunnelDecision,
  GazeStatus,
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
import { DEFAULT_SETTINGS, SIMULATOR_WINDOWS } from "../data/seed";
import {
  buildWindowKey,
  CACHE_TTL_MS,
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
  replaceAllAggregatedLogs,
  replaceAllRules,
  replaceAllSavedSessions,
  saveActiveWorkSessionId,
  saveAggregatedLogs,
  saveAppSettings,
  saveThemePreference,
  saveTokenUsage,
  saveWorkSessions,
  upsertRule,
} from "../services/db";
import { evaluateWindowWithBackendFunnel } from "../services/funnel";
import { playNotificationSound } from "../services/sound";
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
  gazeStatus?: GazeStatus;
  gazeAwayStreakSec?: number;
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
const MAX_FUNNEL_CACHE_ENTRIES = 200;

function pruneFunnelCache(nowMs = Date.now()): void {
  for (const [k, entry] of funnelCacheMap.entries()) {
    if (nowMs - entry.cachedAtMs >= CACHE_TTL_MS) {
      funnelCacheMap.delete(k);
    }
  }
  while (funnelCacheMap.size > MAX_FUNNEL_CACHE_ENTRIES) {
    const oldestKey = funnelCacheMap.keys().next().value;
    if (oldestKey === undefined) break;
    funnelCacheMap.delete(oldestKey);
  }
}
let evaluationSeq = 0;
let ticksSinceLogFlush = 0;
let autoCloseAttemptKey: string | null = null;

export interface AppBackupPayload {
  version: number;
  exportedAt: string;
  theme: ThemeMode;
  settings: AppSettings;
  rules: RuleItem[];
  workSessions: WorkSession[];
  activeSessionId: string;
  sessions: SessionRecord[];
  logs: AggregatedLogEntry[];
  tokenUsage: TokenUsage;
}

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
  gazeStatus: GazeStatus;
  gazeAwayStreakSec: number;
  gazeError: string | null;

  hydrate: (role: "main" | "overlay") => Promise<() => void>;
  setGazeState: (status: GazeStatus, error?: string | null) => void;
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
  advancePomodoroPhase: (isAutoComplete?: boolean) => void;
  resetPomodoroPhase: () => void;
  selectPomodoroPhase: (phase: PomodoroPhase) => void;

  ingestWindowSample: (
    sample: WindowSample,
    opts?: { isWindowSwitch?: boolean; forceEvaluate?: boolean }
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
  exportAppData: () => AppBackupPayload;
  importAppData: (raw: unknown) => Promise<{ ok: boolean; message: string }>;
}

export function getDerivedActiveTarget(
  workSessions: WorkSession[],
  activeSessionId: string
): string {
  return getActiveWorkSession(workSessions, activeSessionId)?.title ?? "";
}

export function getDerivedTaskContext(
  workSessions: WorkSession[],
  activeSessionId: string
): {
  target: string;
  sessionDescription: string;
  currentTask: string;
  pendingTasks: string[];
} {
  const active = getActiveWorkSession(workSessions, activeSessionId);
  const target = active?.title ?? "";
  const sessionDescription = active?.description ?? "";
  const tasks = active?.tasks ?? [];
  const incomplete = tasks.filter((t) => !t.completed);
  const currentTask =
    incomplete.find((t) => t.isCurrent)?.title ?? incomplete[0]?.title ?? "";
  const pendingTasks = incomplete.map((t) => t.title).slice(0, 6);
  return { target, sessionDescription, currentTask, pendingTasks };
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

const IDLE_WINDOW: WindowSample = {
  id: "idle",
  label: "Siap",
  appName: "Menunggu sesi",
  processName: "-",
  windowTitle: "Tekan Mulai untuk deteksi aktivitas",
  processId: 0,
  categoryHint: "work",
};

const IDLE_DECISION: FunnelDecision = {
  classification: "focus",
  layer: "BREAK_PAUSED",
  layerBadge: "Jeda",
  layerLabel: "Siap · Belum dimulai",
  reason: "Sesi fokus belum dimulai. Deteksi aktivitas tidak aktif.",
  reminderMessage: "",
  latencyMs: 0,
  usedAI: false,
  inputTokens: 0,
  outputTokens: 0,
  cacheHit: false,
};

export const useSessionStore = create<SessionStoreState>((set, get) => {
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
      gazeStatus: s.gazeStatus,
      gazeAwayStreakSec: s.gazeAwayStreakSec,
    };
    await emitCrossWindow("lensa-fokus-snapshot", snap);
  };

  const reevaluateCurrentWindow = () => {
    const s = get();
    if (!s.pomodoroRunning) return;
    void s.ingestWindowSample(s.activeWindow, { isWindowSwitch: false });
  };

  return {
    isHydrated: false,
    theme: "light",
    rules: [],
    settings: DEFAULT_SETTINGS,
    sessions: [],
    workSessions: [],
    activeSessionId: "",

    activeTab: "home",
    settingsSubTab: "ai",
    mobileMenuOpen: false,
    homeFullscreen: false,
    overlayVisible: true,
    lastActionNotice: null,

    pomodoroPhase: "focus",
    pomodoroRunning: false,
    pomodoroRemainingSec: DEFAULT_SETTINGS.pomodoroFocusMin * 60,
    completedCycles: 0,
    sessionStartClock: getNowHHMM(),

    focusSec: 0,
    distractedSec: 0,
    privacySec: 0,
    distractedStreakSec: 0,

    activeWindow: IDLE_WINDOW,
    decision: IDLE_DECISION,
    logs: [],
    tempAllows: [],
    stageOverride: null,
    syncedEscalation: null,
    isEvaluatingAi: false,
    tokenUsage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, aiCalls: 0 },
    gazeStatus: "off",
    gazeAwayStreakSec: 0,
    gazeError: null,

    setGazeState: (status, error = null) => {
      const prev = get().gazeStatus;
      set({
        gazeStatus: status,
        gazeError: error,
        ...(status === "focused" || status === "off" || status === "loading" || status === "error"
          ? { gazeAwayStreakSec: 0 }
          : {}),
      });
      if (prev !== status) {
        void broadcastOverlaySnapshot();
      }
    },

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

        set({
          isHydrated: true,
          theme,
          settings,
          rules,
          workSessions,
          activeSessionId: activeWs?.id ?? "",
          sessions: savedSessions,
          logs,
          tokenUsage,
          pomodoroRunning: false,
          pomodoroRemainingSec: getPhaseDurationSec("focus", settings),
          activeWindow: IDLE_WINDOW,
          decision: IDLE_DECISION,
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
                gazeStatus: snap.gazeStatus ?? "off",
                gazeAwayStreakSec: snap.gazeAwayStreakSec ?? 0,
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
                if (!get().pomodoroRunning) return;
                const sample = mapOsWindowToSample(ev.payload);
                void get().ingestWindowSample(sample, { isWindowSwitch: true });
              }
            );
            cleanups.push(unlistenWin);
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
      if (s.activeSessionId === sessionId) return;
      const chosen = s.workSessions.find((item) => item.id === sessionId);
      if (!chosen) return;
      playNotificationSound("switch", s.settings.enableSoundNotifications ?? true);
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
      funnelCacheMap.clear();
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
      if (sessionId === get().activeSessionId) {
        reevaluateCurrentWindow();
      }
    },

    toggleTaskInWorkSession: (sessionId, taskId) => {
      const nextList = toggleTaskInSession(get().workSessions, sessionId, taskId);
      funnelCacheMap.clear();
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
      if (sessionId === get().activeSessionId) {
        reevaluateCurrentWindow();
      }
    },

    setCurrentTaskInWorkSession: (sessionId, taskId) => {
      const nextList = setCurrentTaskInSession(
        get().workSessions,
        sessionId,
        taskId
      );
      funnelCacheMap.clear();
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
      if (sessionId === get().activeSessionId) {
        reevaluateCurrentWindow();
      }
    },

    deleteTaskInWorkSession: (sessionId, taskId) => {
      const nextList = deleteTaskFromSession(
        get().workSessions,
        sessionId,
        taskId
      );
      funnelCacheMap.clear();
      set({ workSessions: nextList });
      void saveWorkSessions(nextList);
      if (sessionId === get().activeSessionId) {
        reevaluateCurrentWindow();
      }
    },

    togglePomodoro: () => {
      const s = get();
      const nextRunning = !s.pomodoroRunning;
      set({
        pomodoroRunning: nextRunning,
        ...(nextRunning ? { sessionStartClock: getNowHHMM() } : {}),
      });
      if (nextRunning) {
        playNotificationSound("start", s.settings.enableSoundNotifications ?? true);
      }
      if (nextRunning && isTauriRuntime()) {
        void (async () => {
          const osWin = await getActiveWindowFromOs();
          if (osWin && get().pomodoroRunning) {
            const sample = mapOsWindowToSample(osWin);
            await get().ingestWindowSample(sample, {
              isWindowSwitch: true,
              forceEvaluate: true,
            });
          }
        })();
      }
      void broadcastOverlaySnapshot();
    },

    advancePomodoroPhase: (isAutoComplete = false) => {
      const s = get();
      playNotificationSound(
        isAutoComplete ? "complete" : "switch",
        s.settings.enableSoundNotifications ?? true
      );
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
      if (s.pomodoroPhase !== phase) {
        playNotificationSound("switch", s.settings.enableSoundNotifications ?? true);
      }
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
      if (!s.pomodoroRunning && !opts?.forceEvaluate) return;

      if (isSwitch) {
        const sameAsCurrent =
          s.activeWindow.appName === nextSample.appName &&
          s.activeWindow.windowTitle === nextSample.windowTitle &&
          s.logs.length > 0 &&
          !opts;
        if (sameAsCurrent) return;
      }

      const seq = ++evaluationSeq;
      const ctx = getDerivedTaskContext(s.workSessions, s.activeSessionId);

      if (isSwitch) {
        set({
          activeWindow: nextSample,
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
        target: ctx.target,
        sessionDescription: ctx.sessionDescription,
        currentTask: ctx.currentTask,
        pendingTasks: ctx.pendingTasks,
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
      pruneFunnelCache();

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

        const stillDistracted = result.classification === "distraction";
        if (!stillDistracted) {
          autoCloseAttemptKey = null;
        }

        return {
          isEvaluatingAi: false,
          decision: result,
          tokenUsage: nextTokenUsage,
          logs: nextLogs,
          distractedStreakSec: stillDistracted ? prev.distractedStreakSec : 0,
          stageOverride: stillDistracted ? prev.stageOverride : null,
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
            s.activeWindow.appName,
            s.activeWindow.windowTitle,
            s.settings.browserCloseMode ?? "tab"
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
      const target = activeWs?.title ?? "Sesi Fokus";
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
        get().advancePomodoroPhase(true);
        return;
      }

      const nextRemaining = s.pomodoroRemainingSec - 1;
      if (nextRemaining >= 1 && nextRemaining <= 10) {
        playNotificationSound(
          "tick",
          s.settings.enableSoundNotifications ?? true,
          nextRemaining <= 3
        );
      }

      let nextFocus = s.focusSec;
      let nextDistracted = s.distractedSec;
      let nextPrivacy = s.privacySec;
      let nextStreak = s.distractedStreakSec;
      let nextGazeStreak = s.gazeAwayStreakSec;

      const isGazeAway =
        s.settings.enableGazeDetection &&
        s.pomodoroPhase === "focus" &&
        (s.gazeStatus === "looking_down" ||
          s.gazeStatus === "looking_away" ||
          s.gazeStatus === "no_face");

      if (isGazeAway) {
        nextGazeStreak += 1;
        const tol = Math.max(1, s.settings.gazeAwayToleranceSec ?? 15);
        if (nextGazeStreak === tol) {
          playNotificationSound("switch", s.settings.enableSoundNotifications ?? true);
        }
      } else {
        nextGazeStreak = 0;
      }

      const gazeDistracted =
        isGazeAway && nextGazeStreak >= Math.max(1, s.settings.gazeAwayToleranceSec ?? 15);

      if (s.decision.classification === "privacy") {
        nextPrivacy += 1;
      } else if (s.pomodoroPhase === "focus") {
        if (gazeDistracted) {
          nextDistracted += 1;
        } else if (s.decision.classification === "focus") {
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
        gazeAwayStreakSec: nextGazeStreak,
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

    exportAppData: () => {
      const s = get();
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        theme: s.theme,
        settings: s.settings,
        rules: s.rules,
        workSessions: s.workSessions,
        activeSessionId: s.activeSessionId,
        sessions: s.sessions,
        logs: s.logs,
        tokenUsage: s.tokenUsage,
      };
    },

    importAppData: async (raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { ok: false, message: "Format file JSON tidak valid." };
      }
      const data = raw as Partial<AppBackupPayload>;
      const nextTheme: ThemeMode = data.theme === "dark" ? "dark" : "light";
      const nextSettings: AppSettings =
        data.settings && typeof data.settings === "object"
          ? { ...DEFAULT_SETTINGS, ...data.settings }
          : get().settings;
      const nextRules = Array.isArray(data.rules) ? data.rules : [];
      const nextWorkSessions = Array.isArray(data.workSessions)
        ? data.workSessions
        : [];
      const nextSessions = Array.isArray(data.sessions) ? data.sessions : [];
      const nextLogs = Array.isArray(data.logs) ? data.logs : [];
      const nextTokenUsage: TokenUsage =
        data.tokenUsage && typeof data.tokenUsage === "object"
          ? {
              inputTokens: Number(data.tokenUsage.inputTokens) || 0,
              outputTokens: Number(data.tokenUsage.outputTokens) || 0,
              totalTokens: Number(data.tokenUsage.totalTokens) || 0,
              aiCalls: Number(data.tokenUsage.aiCalls) || 0,
            }
          : { inputTokens: 0, outputTokens: 0, totalTokens: 0, aiCalls: 0 };

      const candidateActiveId =
        typeof data.activeSessionId === "string" ? data.activeSessionId : "";
      const activeWs = getActiveWorkSession(nextWorkSessions, candidateActiveId);
      const nextActiveId = activeWs?.id ?? "";

      funnelCacheMap.clear();
      seenVisualHashesSet.clear();
      autoCloseAttemptKey = null;
      applyThemeToDom(nextTheme);

      set({
        theme: nextTheme,
        settings: nextSettings,
        rules: nextRules,
        workSessions: nextWorkSessions,
        activeSessionId: nextActiveId,
        sessions: nextSessions,
        logs: nextLogs,
        tokenUsage: nextTokenUsage,
        pomodoroRunning: false,
        pomodoroRemainingSec: getPhaseDurationSec("focus", nextSettings),
        stageOverride: null,
        distractedStreakSec: 0,
      });

      await Promise.all([
        saveThemePreference(nextTheme),
        saveAppSettings(nextSettings),
        replaceAllRules(nextRules),
        saveWorkSessions(nextWorkSessions),
        saveActiveWorkSessionId(nextActiveId),
        replaceAllSavedSessions(nextSessions),
        replaceAllAggregatedLogs(nextLogs),
        saveTokenUsage(nextTokenUsage),
        clearPersistentFunnelCache(),
      ]);

      await broadcastOverlaySnapshot();

      return {
        ok: true,
        message: `Impor berhasil (${nextWorkSessions.length} sesi, ${nextRules.length} aturan, ${nextLogs.length} log).`,
      };
    },
  };
});
