import React, { useEffect, useState } from 'react';
import {
  Check,
  Coffee,
  Eye,
  Minimize2,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  ActivityClassification,
  AggregatedLogEntry,
  AppSettings,
  FunnelDecision,
  PomodoroPhase,
  ThemeMode,
  WindowSample,
  WorkTaskItem,
} from '../types/lensa';
import {
  formatClockTimer,
  formatDurationCompact,
  formatDurationHMS,
} from '../engine/funnel';

interface HomeFullscreenModeProps {
  target: string;
  sessionDescription: string;
  tasks: WorkTaskItem[];
  onAddTask: (title: string) => void;
  onToggleTaskComplete: (id: string) => void;
  onSetCurrentTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  logs: AggregatedLogEntry[];
  pomodoroPhase: PomodoroPhase;
  pomodoroRemainingSec: number;
  pomodoroTotalSec: number;
  pomodoroRunning: boolean;
  completedCycles: number;
  settings: AppSettings;
  onTogglePomodoro: () => void;
  onSkipPhase: () => void;
  onResetPhase: () => void;
  onSelectPhase: (phase: PomodoroPhase) => void;
  focusSec: number;
  distractedSec: number;
  privacySec: number;
  activeWindow: WindowSample;
  decision: FunnelDecision;
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  onExitFullscreen: () => void;
}

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Fokus',
  short_break: 'Istirahat',
  long_break: 'Ist. Panjang',
};

function getClassificationMeta(classification: ActivityClassification): {
  label: string;
  colorClass: string;
} {
  switch (classification) {
    case 'focus':
      return { label: 'Fokus', colorClass: 'text-[var(--accent-focus)]' };
    case 'distraction':
      return { label: 'Distraksi', colorClass: 'text-[var(--accent-terracotta)]' };
    case 'privacy':
      return { label: 'Privasi', colorClass: 'text-[var(--accent-privacy)]' };
    case 'break_paused':
      return { label: 'Istirahat', colorClass: 'text-[var(--accent-focus)]' };
  }
}

export const HomeFullscreenMode: React.FC<HomeFullscreenModeProps> = ({
  target,
  sessionDescription: _sessionDescription,
  tasks,
  onAddTask,
  onToggleTaskComplete,
  onSetCurrentTask,
  onDeleteTask,
  logs,
  pomodoroPhase,
  pomodoroRemainingSec,
  pomodoroTotalSec,
  pomodoroRunning,
  completedCycles,
  settings,
  onTogglePomodoro,
  onSkipPhase,
  onResetPhase,
  onSelectPhase,
  focusSec,
  distractedSec,
  privacySec,
  activeWindow,
  decision,
  theme,
  onToggleTheme,
  onExitFullscreen,
}) => {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<'all' | 'focus' | 'distraction' | 'privacy'>('all');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExitFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onExitFullscreen]);

  const safeTotal = Math.max(1, pomodoroTotalSec);
  const elapsedRatio = Math.min(1, Math.max(0, 1 - pomodoroRemainingSec / safeTotal));
  const ringRadius = 114;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - elapsedRatio);

  const completedCount = tasks.filter((t) => t.completed).length;
  const activeTaskCount = tasks.length - completedCount;

  const filteredLogs = logs.filter((entry) => {
    if (logFilter !== 'all' && entry.classification !== logFilter) return false;
    return true;
  });

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTaskTitle.trim();
    if (!cleaned) {
      setTaskError('Masukkan nama tugas terlebih dahulu.');
      return;
    }
    setTaskError(null);
    onAddTask(cleaned);
    setNewTaskTitle('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode Layar Penuh Lensa Fokus"
      data-testid="home-fullscreen-mode"
      className="fixed inset-0 z-50 bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden"
    >
      {/* Minimal Top Bar */}
      <header className="h-14 shrink-0 px-4 sm:px-8 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-focus-solid)] text-white">
            <Eye className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate leading-tight">
              {target}
            </p>
            <p className="hidden sm:block text-[11px] font-mono text-[var(--text-muted)] truncate">
              {activeWindow.appName} · {decision.layerBadge}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={
              theme === 'dark'
                ? 'Ganti ke tema Warm Paper'
                : 'Ganti ke tema Night Desk'
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onExitFullscreen}
            aria-label="Keluar layar penuh (Esc)"
            title="Keluar (Esc)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
          >
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
        {/* KIRI: Jam Pomodoro */}
        <section
          aria-labelledby="fs-pomodoro-heading"
          data-testid="fs-pomodoro-pane"
          className="lg:col-span-5 lg:border-r lg:border-[var(--border-hairline)] px-6 sm:px-10 py-8 flex flex-col justify-between items-center"
        >
          <div className="w-full max-w-md flex flex-col items-center">
            <div className="w-full flex items-baseline justify-between gap-2">
              <h2
                id="fs-pomodoro-heading"
                className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
              >
                Pomodoro
              </h2>
              <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                {completedCycles}/{settings.pomodoroCyclesBeforeLongBreak}
              </span>
            </div>

            <div
              role="group"
              aria-label="Pilih fase Pomodoro layar penuh"
              className="mt-4 w-full flex items-center gap-5 border-b border-[var(--border-hairline)]"
            >
              {(['focus', 'short_break', 'long_break'] as PomodoroPhase[]).map((phase) => {
                const active = pomodoroPhase === phase;
                return (
                  <button
                    key={phase}
                    type="button"
                    onClick={() => onSelectPhase(phase)}
                    aria-pressed={active}
                    className={`relative pb-2.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {phase === 'focus' ? (
                      'Fokus'
                    ) : phase === 'short_break' ? (
                      <>
                        <span className="sm:hidden">Ist. Pendek</span>
                        <span className="hidden sm:inline">Istirahat Pendek</span>
                      </>
                    ) : (
                      <>
                        <span className="sm:hidden">Ist. Panjang</span>
                        <span className="hidden sm:inline">Istirahat Panjang</span>
                      </>
                    )}
                    {active && (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 -bottom-px h-0.5 ${
                          phase === 'focus'
                            ? 'bg-[var(--accent-focus)]'
                            : 'bg-[var(--accent-amber)]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="my-8 flex flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              <svg
                className="h-60 w-60 sm:h-72 sm:w-72 -rotate-90"
                viewBox="0 0 260 260"
                aria-hidden="true"
              >
                <circle
                  cx="130"
                  cy="130"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth="6"
                />
                <circle
                  cx="130"
                  cy="130"
                  r={ringRadius}
                  fill="none"
                  stroke={
                    pomodoroPhase === 'focus'
                      ? 'var(--accent-focus)'
                      : 'var(--accent-amber)'
                  }
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-300"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {PHASE_LABELS[pomodoroPhase]}
                </span>
                <span
                  data-testid="fs-pomodoro-clock"
                  className="mt-1.5 font-mono text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
                >
                  {formatClockTimer(pomodoroRemainingSec)}
                </span>
                <span className="mt-2.5 text-xs text-[var(--text-muted)]">
                  {pomodoroPhase !== 'focus' ? (
                    <span className="inline-flex items-center gap-1 text-[var(--accent-focus)]">
                      <Coffee className="h-3.5 w-3.5" />
                      <span>Sensor dijeda</span>
                    </span>
                  ) : pomodoroRunning ? (
                    'Berjalan'
                  ) : (
                    'Dijeda'
                  )}
                </span>
              </div>
            </div>

            <div className="mt-7 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onResetPhase}
                aria-label="Atur ulang timer"
                title="Reset"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onTogglePomodoro}
                aria-label={pomodoroRunning ? 'Jeda timer' : 'Lanjutkan timer'}
                title={pomodoroRunning ? 'Jeda' : 'Mulai'}
                className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                {pomodoroRunning ? (
                  <Pause className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Play className="h-5 w-5 translate-x-0.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onSkipPhase}
                aria-label="Lewati ke fase berikutnya"
                title="Lewati"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="w-full max-w-md pt-5 border-t border-[var(--border-hairline)] grid grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Durasi Fokus</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--accent-focus)]">
                {formatDurationHMS(focusSec)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Terdistraksi</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--accent-terracotta)]">
                {formatDurationHMS(distractedSec)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Jeda Privasi</p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--accent-privacy)]">
                {formatDurationHMS(privacySec)}
              </p>
            </div>
          </div>
        </section>

        {/* KANAN: Atas = List Tugas Berjalan, Bawah = Log Aktivitas */}
        <div className="lg:col-span-7 flex flex-col min-h-0 lg:overflow-hidden divide-y divide-[var(--border-hairline)] border-t lg:border-t-0 border-[var(--border-hairline)]">
          {/* KANAN ATAS: List Tugas yang Sedang Berjalan */}
          <section
            aria-labelledby="fs-tasks-heading"
            data-testid="fs-tasks-pane"
            className="flex-1 min-h-0 flex flex-col px-6 sm:px-8 py-5 lg:overflow-hidden"
          >
            <div className="flex items-baseline justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2
                  id="fs-tasks-heading"
                  className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Tugas
                </h2>
                <p className="text-xs font-mono text-[var(--text-muted)] mt-0.5 tabular-nums">
                  {activeTaskCount} aktif · {completedCount}/{tasks.length}
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums font-medium text-[var(--accent-focus)] shrink-0">
                {tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0}%
              </span>
            </div>

            <form onSubmit={handleAddTaskSubmit} className="mt-3.5 shrink-0">
              <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] focus-within:border-[var(--accent-focus)] transition-colors pb-1.5">
                <label htmlFor="fs-new-task-input" className="sr-only">
                  Tambah tugas baru pada mode layar penuh
                </label>
                <input
                  id="fs-new-task-input"
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => {
                    setNewTaskTitle(e.target.value);
                    if (taskError) setTaskError(null);
                  }}
                  placeholder="Tambah tugas..."
                  className="flex-1 min-w-0 bg-transparent py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Tambah tugas"
                  title="Tambah"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white transition-colors shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {taskError && (
                <p role="alert" className="mt-1 text-xs text-[var(--accent-terracotta)]">
                  {taskError}
                </p>
              )}
            </form>

            <div className="mt-2 flex-1 min-h-0 lg:overflow-y-auto pr-1">
              {tasks.length === 0 ? (
                <p className="py-6 text-xs text-[var(--text-muted)] text-center">
                  Belum ada daftar tugas pada sesi ini.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {tasks.map((task) => {
                    const isFocusedStep = task.isCurrent && !task.completed;
                    return (
                      <li
                        key={task.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={task.completed}
                            aria-label={`Tandai selesai '${task.title}'`}
                            onClick={() => onToggleTaskComplete(task.id)}
                            className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              task.completed
                                ? 'border-[var(--accent-focus-solid)] bg-[var(--accent-focus-solid)] text-white'
                                : isFocusedStep
                                ? 'border-[var(--accent-focus)] bg-transparent'
                                : 'border-[var(--border-hairline)] bg-transparent hover:border-[var(--accent-focus)]'
                            }`}
                          >
                            {task.completed && <Check className="h-3 w-3" />}
                          </button>

                        <div className="min-w-0 flex-1 flex items-center gap-2">
                          {isFocusedStep && (
                            <span
                              aria-label="Tugas aktif"
                              title="Aktif"
                              className="h-2 w-2 rounded-full bg-[var(--accent-focus)] shrink-0"
                            />
                          )}
                          <p
                            className={`text-sm leading-snug break-words ${
                              task.completed
                                ? 'line-through text-[var(--text-muted)]'
                                : isFocusedStep
                                ? 'font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {task.title}
                          </p>
                        </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!task.completed && !task.isCurrent && (
                            <button
                              type="button"
                              onClick={() => onSetCurrentTask(task.id)}
                              className="px-2 py-1 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                            >
                              Kerjakan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            aria-label={`Hapus tugas '${task.title}'`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* KANAN BAWAH: Log Aktivitas Jendela */}
          <section
            aria-labelledby="fs-logs-heading"
            data-testid="fs-logs-pane"
            className="flex-1 min-h-0 flex flex-col px-6 sm:px-8 py-5 lg:overflow-hidden"
          >
            <div className="flex flex-wrap items-end justify-between gap-3 shrink-0 pb-3 border-b border-[var(--border-hairline)]">
              <div>
                <h2
                  id="fs-logs-heading"
                  className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Log
                </h2>
                <p className="text-xs font-mono text-[var(--text-muted)] mt-0.5 tabular-nums">
                  {filteredLogs.length}
                </p>
              </div>

              <div
                role="group"
                aria-label="Filter log layar penuh"
                className="flex items-center gap-4"
              >
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'focus', label: 'Fokus' },
                    { id: 'distraction', label: 'Distraksi' },
                    { id: 'privacy', label: 'Privasi' },
                  ] as const
                ).map((tab) => {
                  const active = logFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLogFilter(tab.id)}
                      aria-pressed={active}
                      className={`relative pb-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--accent-focus)]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-0 lg:overflow-y-auto pr-1">
              {filteredLogs.length === 0 ? (
                <p className="py-6 text-xs text-[var(--text-muted)] text-center">
                  Tidak ada log aktivitas pada filter ini.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {filteredLogs.map((entry) => {
                    const meta = getClassificationMeta(entry.classification);
                    return (
                      <li
                        key={entry.id}
                        className="py-2.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                              {entry.appName}
                            </span>
                            <span className={`text-xs font-medium shrink-0 ${meta.colorClass}`}>
                              {meta.label}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                              {entry.layerBadge}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                            {entry.windowTitle}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-xs font-medium tabular-nums text-[var(--text-primary)]">
                            {formatDurationCompact(entry.durationSec)}
                          </p>
                          <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                            {entry.switchCount}×
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
