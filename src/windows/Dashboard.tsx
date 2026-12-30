import { useCallback, useEffect, useMemo } from "react";
import { Menu } from "lucide-react";
import type { SettingsSubTab, TabId } from "../types/lensa";
import { computeDailySummary } from "../engine/funnel";
import { getActiveWorkSession } from "../engine/sessions";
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
import { MascotAvatar } from "../components/MascotAvatar";
import { GazeMonitorController } from "../components/GazeMonitorController";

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
    exportAppData,
    importAppData,
    gazeStatus,
    gazeAwayStreakSec,
    gazeError,
  } = useSessionStore();

  const activeSession = useMemo(
    () => getActiveWorkSession(workSessions, activeSessionId),
    [workSessions, activeSessionId]
  );

  const target = activeSession?.title ?? "";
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
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-[var(--bg-canvas)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 relative flex items-center justify-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden absolute left-4 sm:left-6 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-pixel-sm text-[var(--text-primary)] hover:border-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="hidden sm:inline-block h-2 w-2 bg-[var(--accent-focus)] shrink-0"
              />
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight leading-tight text-[var(--text-primary)] truncate">
                {activeTab === "settings"
                  ? SETTINGS_SUB_TITLES[settingsSubTab]
                  : TAB_TITLES[activeTab]}
              </h1>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("home")}
              aria-label="Lensa Fokus: Kembali ke Home"
              title="Lensa Fokus"
              className="pixel-btn absolute right-4 sm:right-6 lg:right-8 inline-flex h-10 w-10 items-center justify-center rounded-[4px] bg-[var(--bg-surface)] overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
            >
              <MascotAvatar mood="sigma" className="h-9 w-9" />
            </button>
          </div>
          <div aria-hidden="true" className="pixel-dither-edge" />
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
              onSkipPhase={() => advancePomodoroPhase(false)}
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
              onUpdateSettings={updateSettings}
              gazeStatus={gazeStatus}
              gazeAwayStreakSec={gazeAwayStreakSec}
              gazeError={gazeError}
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
              onExportData={exportAppData}
              onImportData={importAppData}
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
          onSkipPhase={() => advancePomodoroPhase(false)}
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

      {/* Headless local camera gaze monitor (only active when toggled ON during focus) */}
      <GazeMonitorController />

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
          gazeStatus={gazeStatus}
          gazeAwayStreakSec={gazeAwayStreakSec}
          gazeAwayToleranceSec={settings.gazeAwayToleranceSec ?? 15}
          onReturnToWork={returnToWork}
          onAllowFor15Min={allowCurrentWindow15Min}
          onCloseDistractingApp={() => void closeDistractingApp()}
          onDismissCard={dismissOverlayCard}
        />
      )}
    </div>
  );
}
