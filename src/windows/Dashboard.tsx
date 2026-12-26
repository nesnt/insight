import { useCallback, useEffect, useMemo } from "react";
import { BookmarkCheck, Menu } from "lucide-react";
import type { SettingsSubTab, TabId } from "../types/lensa";
import { computeDailySummary } from "../engine/funnel";
import { getActiveWorkSession } from "../engine/sessions";
import { DEFAULT_TARGET } from "../data/seed";
import {
  getDerivedEscalation,
  getPhaseDurationSec,
  useSessionStore,
} from "../store/sessionStore";
import { isTauriRuntime } from "../services/tauriBridge";
import { Sidebar } from "../components/Sidebar";
import { HomeView } from "../components/HomeView";
import { HomeFullscreenMode } from "../components/HomeFullscreenMode";
import { WorkSessionsView } from "../components/WorkSessionsView";
import { FocusDeskView } from "../components/FocusDeskView";
import { RulesPrivacyView } from "../components/RulesPrivacyView";
import { DailySummaryView } from "../components/DailySummaryView";
import { SettingsView } from "../components/SettingsView";
import { FloatingOverlay } from "../components/FloatingOverlay";

const TAB_TITLES: Record<TabId, string> = {
  home: "Home",
  sessions: "Sesi & Daftar Kerja",
  "focus-desk": "Meja Fokus Kontekstual",
  rules: "Aturan & Privasi",
  summary: "Ringkasan Harian",
  settings: "Pengaturan",
};

const SETTINGS_SUB_TITLES: Record<SettingsSubTab, string> = {
  ai: "Pengaturan AI",
  pomodoro: "Pengaturan Pomodoro",
  permissions: "Pengaturan Izin",
};

export function Dashboard() {
  const {
    theme,
    setTheme,
    rules,
    settings,
    sessions,
    workSessions,
    activeSessionId,
    activeTab,
    setActiveTab,
    settingsSubTab,
    setSettingsSubTab,
    mobileMenuOpen,
    setMobileMenuOpen,
    homeFullscreen,
    setHomeFullscreen,
    overlayVisible,
    toggleOverlayVisible,
    lastActionNotice,
    pomodoroPhase,
    pomodoroRunning,
    pomodoroRemainingSec,
    completedCycles,
    focusSec,
    distractedSec,
    privacySec,
    distractedStreakSec,
    activeWindow,
    decision,
    logs,
    tempAllows,
    stageOverride,
    isEvaluatingAi,
    tokenUsage,
    applyTarget,
    selectActiveSession,
    createNewWorkSession,
    removeWorkSession,
    addTaskToWorkSession,
    toggleTaskInWorkSession,
    setCurrentTaskInWorkSession,
    deleteTaskInWorkSession,
    togglePomodoro,
    advancePomodoroPhase,
    resetPomodoroPhase,
    selectPomodoroPhase,
    ingestWindowSample,
    simulateEscalation,
    returnToWork,
    allowCurrentWindow15Min,
    closeDistractingApp,
    dismissOverlayCard,
    addRule,
    moveRule,
    deleteRule,
    saveCurrentSessionToHistory,
    deleteSavedSession,
    updateSettings,
    resetTokenUsage,
    revokeTempAllow,
    clearAllTempAllows,
  } = useSessionStore();

  const activeSession = useMemo(
    () => getActiveWorkSession(workSessions, activeSessionId),
    [workSessions, activeSessionId]
  );

  const target = activeSession?.title ?? DEFAULT_TARGET;
  const sessionDescription = activeSession?.description ?? "";
  const tasks = activeSession?.tasks ?? [];
  const completedTasksCount = tasks.filter((t) => t.completed).length;

  const escalation = useMemo(
    () =>
      getDerivedEscalation({
        decision,
        distractedStreakSec,
        settings,
        activeWindow,
        pomodoroPhase,
      }),
    [activeWindow, decision, distractedStreakSec, pomodoroPhase, settings]
  );

  const dailySummary = useMemo(
    () =>
      computeDailySummary(
        sessions,
        { focusSec, distractedSec, privacySec },
        logs
      ),
    [distractedSec, focusSec, logs, privacySec, sessions]
  );

  const handleEnterFullscreen = useCallback(() => {
    setHomeFullscreen(true);
    try {
      if (
        document.documentElement.requestFullscreen &&
        !document.fullscreenElement
      ) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // Fallback to in-app viewport fullscreen
    }
  }, [setHomeFullscreen]);

  const handleExitFullscreen = useCallback(() => {
    setHomeFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore native exit errors
    }
  }, [setHomeFullscreen]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab, settingsSubTab]);

  const inTauri = isTauriRuntime();
  const effectiveStage = stageOverride ?? escalation.stage;
  const showDesktopTerracottaFrame =
    inTauri && effectiveStage === "stage3" && settings.enableStage3Border;

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Stage 3 Terracotta Frame Accent when running inside Tauri main window */}
      {showDesktopTerracottaFrame && (
        <div
          aria-hidden="true"
          data-testid="stage3-terracotta-frame"
          className="pointer-events-none fixed inset-0 z-30 border-[5px] border-[var(--accent-terracotta)]/75 transition-opacity duration-200"
        />
      )}

      {/* Left Navigation Sidebar */}
      <Sidebar
        activeTab={activeTab}
        settingsSubTab={settingsSubTab}
        onSelectTab={setActiveTab}
        onSelectSettingsSubTab={setSettingsSubTab}
        theme={theme}
        onToggleTheme={setTheme}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        ruleCount={rules.length}
        sessionCount={sessions.length}
        taskCount={tasks.filter((t) => !t.completed).length}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Airy Top Header harmonized with slim icon rail */}
        <header className="sticky top-0 z-20 px-4 sm:px-6 lg:px-8 bg-[var(--bg-canvas)]/95 backdrop-blur-xs">
          <div className="max-w-[1200px] mx-auto py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight text-[var(--text-primary)] truncate">
                  {activeTab === "settings"
                    ? SETTINGS_SUB_TITLES[settingsSubTab]
                    : TAB_TITLES[activeTab]}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={saveCurrentSessionToHistory}
              aria-label="Simpan sesi aktif ke riwayat"
              title="Simpan Sesi"
              className="inline-flex h-10 items-center gap-1.5 px-3 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
            >
              <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Simpan</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === "home" && (
            <HomeView
              target={target}
              sessionDescription={sessionDescription}
              onApplyTarget={applyTarget}
              tasks={tasks}
              onAddTask={(title) => {
                if (activeSession) addTaskToWorkSession(activeSession.id, title);
              }}
              onToggleTaskComplete={(id) => {
                if (activeSession) toggleTaskInWorkSession(activeSession.id, id);
              }}
              onSetCurrentTask={(id) => {
                if (activeSession) setCurrentTaskInWorkSession(activeSession.id, id);
              }}
              onDeleteTask={(id) => {
                if (activeSession) deleteTaskInWorkSession(activeSession.id, id);
              }}
              pomodoroPhase={pomodoroPhase}
              pomodoroRemainingSec={pomodoroRemainingSec}
              pomodoroTotalSec={getPhaseDurationSec(pomodoroPhase, settings)}
              pomodoroRunning={pomodoroRunning}
              completedCycles={completedCycles}
              settings={settings}
              onTogglePomodoro={togglePomodoro}
              onSkipPhase={advancePomodoroPhase}
              onResetPhase={resetPomodoroPhase}
              onSelectPhase={selectPomodoroPhase}
              focusSec={focusSec}
              distractedSec={distractedSec}
              privacySec={privacySec}
              activeWindow={activeWindow}
              decision={decision}
              onOpenFocusDesk={() => setActiveTab("focus-desk")}
              onOpenWorkSessions={() => setActiveTab("sessions")}
              onEnterFullscreen={handleEnterFullscreen}
            />
          )}

          {activeTab === "sessions" && (
            <WorkSessionsView
              workSessions={workSessions}
              activeSessionId={activeSession?.id ?? ""}
              onSelectActiveSession={selectActiveSession}
              onCreateWorkSession={createNewWorkSession}
              onDeleteWorkSession={removeWorkSession}
              onAddTaskToSession={addTaskToWorkSession}
              onToggleTaskInSession={toggleTaskInWorkSession}
              onSetCurrentTaskInSession={setCurrentTaskInWorkSession}
              onDeleteTaskInSession={deleteTaskInWorkSession}
              onOpenFocusDesk={() => setActiveTab("focus-desk")}
            />
          )}

          {activeTab === "focus-desk" && (
            <FocusDeskView
              target={target}
              sessionDescription={sessionDescription}
              completedTasksCount={completedTasksCount}
              totalTasksCount={tasks.length}
              settings={settings}
              focusSec={focusSec}
              distractedSec={distractedSec}
              privacySec={privacySec}
              activeWindow={activeWindow}
              decision={decision}
              escalation={escalation}
              stageOverride={stageOverride}
              isEvaluatingAi={isEvaluatingAi}
              lastActionNotice={lastActionNotice}
              onAllowCurrentWindow15Min={allowCurrentWindow15Min}
              logs={logs}
              onSimulateWindow={(sample) =>
                void ingestWindowSample(sample, { isWindowSwitch: true })
              }
              onSimulateEscalation={simulateEscalation}
              onOpenWorkSessions={() => setActiveTab("sessions")}
            />
          )}

          {activeTab === "rules" && (
            <RulesPrivacyView
              rules={rules}
              onAddRule={addRule}
              onMoveRule={moveRule}
              onDeleteRule={deleteRule}
            />
          )}

          {activeTab === "summary" && (
            <DailySummaryView
              metrics={dailySummary}
              sessions={sessions}
              onSaveCurrentSession={saveCurrentSessionToHistory}
              onDeleteSession={deleteSavedSession}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              activeSubTab={settingsSubTab}
              onSelectSubTab={setSettingsSubTab}
              settings={settings}
              tokenUsage={tokenUsage}
              tempAllows={tempAllows}
              onUpdateSettings={updateSettings}
              onResetTokenUsage={resetTokenUsage}
              onRevokeTempAllow={revokeTempAllow}
              onClearAllTempAllows={clearAllTempAllows}
            />
          )}
        </main>
      </div>

      {/* Home Fullscreen Workspace */}
      {homeFullscreen && (
        <HomeFullscreenMode
          target={target}
          sessionDescription={sessionDescription}
          tasks={tasks}
          onAddTask={(title) => {
            if (activeSession) addTaskToWorkSession(activeSession.id, title);
          }}
          onToggleTaskComplete={(id) => {
            if (activeSession) toggleTaskInWorkSession(activeSession.id, id);
          }}
          onSetCurrentTask={(id) => {
            if (activeSession) setCurrentTaskInWorkSession(activeSession.id, id);
          }}
          onDeleteTask={(id) => {
            if (activeSession) deleteTaskInWorkSession(activeSession.id, id);
          }}
          logs={logs}
          pomodoroPhase={pomodoroPhase}
          pomodoroRemainingSec={pomodoroRemainingSec}
          pomodoroTotalSec={getPhaseDurationSec(pomodoroPhase, settings)}
          pomodoroRunning={pomodoroRunning}
          completedCycles={completedCycles}
          settings={settings}
          onTogglePomodoro={togglePomodoro}
          onSkipPhase={advancePomodoroPhase}
          onResetPhase={resetPomodoroPhase}
          onSelectPhase={selectPomodoroPhase}
          focusSec={focusSec}
          distractedSec={distractedSec}
          privacySec={privacySec}
          activeWindow={activeWindow}
          decision={decision}
          theme={theme}
          onToggleTheme={setTheme}
          onExitFullscreen={handleExitFullscreen}
        />
      )}

      {/* In-app Floating Overlay preview when running in web browser (Tauri desktop uses dedicated always-on-top OS overlay window) */}
      {!inTauri && !homeFullscreen && (
        <FloatingOverlay
          visible={overlayVisible}
          onToggleVisible={toggleOverlayVisible}
          target={target}
          activeWindow={activeWindow}
          decision={decision}
          escalation={escalation}
          pomodoroPhase={pomodoroPhase}
          pomodoroRemainingSec={pomodoroRemainingSec}
          enableStage3Border={settings.enableStage3Border}
          enableStage3AutoClose={settings.enableStage3AutoClose}
          stageOverride={stageOverride}
          onReturnToWork={returnToWork}
          onAllowFor15Min={allowCurrentWindow15Min}
          onCloseDistractingApp={() => void closeDistractingApp()}
          onDismissCard={dismissOverlayCard}
        />
      )}
    </div>
  );
}
