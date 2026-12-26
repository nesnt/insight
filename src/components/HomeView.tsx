import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  Coffee,
  Edit3,
  Eye,
  Lock,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  FunnelDecision,
  PomodoroPhase,
  WindowSample,
  WorkTaskItem,
} from '../types/lensa';
import { formatClockTimer, formatDurationHMS } from '../engine/funnel';

interface HomeViewProps {
  target: string;
  sessionDescription: string;
  onApplyTarget: (nextTarget: string) => void;
  tasks: WorkTaskItem[];
  onAddTask: (title: string) => void;
  onToggleTaskComplete: (id: string) => void;
  onSetCurrentTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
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
  onOpenFocusDesk: () => void;
  onOpenWorkSessions: () => void;
  onEnterFullscreen: () => void;
}

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Fokus',
  short_break: 'Istirahat',
  long_break: 'Ist. Panjang',
};

export const HomeView: React.FC<HomeViewProps> = ({
  target,
  sessionDescription,
  onApplyTarget,
  tasks,
  onAddTask,
  onToggleTaskComplete,
  onSetCurrentTask,
  onDeleteTask,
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
  onOpenFocusDesk,
  onOpenWorkSessions,
  onEnterFullscreen,
}) => {
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(target);
  const [targetError, setTargetError] = useState<string | null>(null);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);

  const safeTotal = Math.max(1, pomodoroTotalSec);
  const elapsedRatio = Math.min(1, Math.max(0, 1 - pomodoroRemainingSec / safeTotal));
  const ringRadius = 96;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - elapsedRatio);

  const completedCount = tasks.filter((t) => t.completed).length;
  const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = targetDraft.trim();
    if (!cleaned) {
      setTargetError('Isi judul sesi.');
      return;
    }
    setTargetError(null);
    onApplyTarget(cleaned);
    setEditingTarget(false);
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTaskTitle.trim();
    if (!cleaned) {
      setTaskError('Isi nama tugas.');
      return;
    }
    setTaskError(null);
    onAddTask(cleaned);
    setNewTaskTitle('');
  };

  return (
    <div className="pt-1 pb-24">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-y-10 xl:gap-y-0 items-start">
        {/* Kiri: Timer Pomodoro */}
        <section
          aria-labelledby="home-pomodoro-heading"
          className="xl:col-span-5 xl:pr-10 xl:border-r xl:border-[var(--border-hairline)] flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2
                  id="home-pomodoro-heading"
                  className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Pomodoro
                </h2>
                <span
                  aria-label={`Siklus ${completedCycles} dari ${settings.pomodoroCyclesBeforeLongBreak}`}
                  className="font-mono text-xs tabular-nums text-[var(--text-muted)]"
                >
                  {completedCycles}/{settings.pomodoroCyclesBeforeLongBreak}
                </span>
              </div>

              <button
                type="button"
                onClick={onEnterFullscreen}
                aria-label="Mode layar penuh"
                title="Mode Layar Penuh"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Phase Tabs */}
            <div
              role="group"
              aria-label="Pilih fase Pomodoro"
              className="mt-4 flex items-center gap-5 border-b border-[var(--border-hairline)]"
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
                    {phase === 'focus'
                      ? 'Fokus'
                      : phase === 'short_break'
                      ? 'Ist. Pendek'
                      : 'Ist. Panjang'}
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

            {/* Circular Timer */}
            <div className="my-8 flex flex-col items-center justify-center">
              <div className="relative flex items-center justify-center">
                <svg
                  className="h-60 w-60 -rotate-90"
                  viewBox="0 0 220 220"
                  aria-hidden="true"
                >
                  <circle
                    cx="110"
                    cy="110"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--border-hairline)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="110"
                    cy="110"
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

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  <span className="text-xs font-medium text-[var(--text-muted)] inline-flex items-center gap-1.5">
                    {pomodoroPhase !== 'focus' ? (
                      <Coffee className="h-3.5 w-3.5 text-[var(--accent-amber)]" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          pomodoroRunning ? 'bg-[var(--accent-focus)]' : 'bg-[var(--text-muted)]'
                        }`}
                      />
                    )}
                    <span>{PHASE_LABELS[pomodoroPhase]}</span>
                  </span>
                  <span
                    data-testid="home-pomodoro-clock"
                    className="mt-1 font-mono text-5xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]"
                  >
                    {formatClockTimer(pomodoroRemainingSec)}
                  </span>
                </div>
              </div>
            </div>

            {/* Icon-First Timer Controls */}
            <div className="flex items-center justify-center gap-3">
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

          {/* Compact Counters with Icons */}
          <div className="mt-8 pt-5 border-t border-[var(--border-hairline)] grid grid-cols-3 gap-4">
            <div title="Durasi Fokus">
              <p className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
                <span>Fokus</span>
              </p>
              <p className="mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums text-[var(--accent-focus)]">
                {formatDurationHMS(focusSec)}
              </p>
            </div>
            <div title="Waktu Terdistraksi">
              <p className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" aria-hidden="true" />
                <span>Distraksi</span>
              </p>
              <p className="mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums text-[var(--accent-terracotta)]">
                {formatDurationHMS(distractedSec)}
              </p>
            </div>
            <div title="Jeda Privasi">
              <p className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5 text-[var(--accent-privacy)]" aria-hidden="true" />
                <span>Privasi</span>
              </p>
              <p className="mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums text-[var(--accent-privacy)]">
                {formatDurationHMS(privacySec)}
              </p>
            </div>
          </div>
        </section>

        {/* Kanan: Sesi Aktif & Daftar Tugas */}
        <section
          aria-labelledby="home-tasks-heading"
          className="xl:col-span-7 xl:pl-10 pt-8 xl:pt-0 border-t xl:border-t-0 border-[var(--border-hairline)] flex flex-col justify-between"
        >
          <div className="space-y-6">
            {/* Active Session Header */}
            <div className="pb-5 border-b border-[var(--border-hairline)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 flex items-start gap-2.5">
                  <Target
                    className="h-5 w-5 mt-0.5 shrink-0 text-[var(--accent-focus)]"
                    aria-hidden="true"
                  />
                  {editingTarget ? (
                    <form onSubmit={handleSaveTarget} className="flex-1 min-w-0 space-y-1.5">
                      <label htmlFor="home-target-edit" className="sr-only">
                        Judul sesi kerja aktif
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="home-target-edit"
                          type="text"
                          value={targetDraft}
                          autoFocus
                          onChange={(e) => {
                            setTargetDraft(e.target.value);
                            if (targetError) setTargetError(null);
                          }}
                          className="flex-1 min-w-0 border-b border-[var(--accent-focus)] bg-transparent px-0.5 py-1 text-base font-semibold text-[var(--text-primary)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Simpan judul sesi"
                          title="Simpan"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-focus-solid)] text-white"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTarget(false)}
                          aria-label="Batal ubah judul"
                          title="Batal"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      {targetError && (
                        <p role="alert" className="text-xs text-[var(--accent-terracotta)]">
                          {targetError}
                        </p>
                      )}
                    </form>
                  ) : (
                    <div className="min-w-0">
                      <h2
                        id="home-tasks-heading"
                        data-testid="home-active-target"
                        className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] leading-snug"
                      >
                        {target}
                      </h2>
                      {sessionDescription && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-1">
                          {sessionDescription}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {!editingTarget && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetDraft(target);
                        setTargetError(null);
                        setEditingTarget(true);
                      }}
                      aria-label="Ubah judul sesi"
                      title="Ubah Judul"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onOpenWorkSessions}
                      aria-label="Ganti sesi kerja"
                      title="Ganti Sesi"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--accent-focus)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {/* Compact Monitor Link */}
              <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={onOpenFocusDesk}
                  className="inline-flex items-center gap-1.5 font-mono text-[var(--text-secondary)] hover:text-[var(--accent-focus)] transition-colors truncate"
                >
                  <Activity className="h-3.5 w-3.5 shrink-0 text-[var(--accent-focus)]" aria-hidden="true" />
                  <span className="truncate">{activeWindow.appName}</span>
                  <span className="text-[var(--text-muted)]">· {decision.layerBadge}</span>
                </button>
                <span className="font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                  {completedCount}/{tasks.length}
                </span>
              </div>
            </div>

            {/* Quick Add Task */}
            <form onSubmit={handleAddTaskSubmit}>
              <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] focus-within:border-[var(--accent-focus)] transition-colors pb-1.5">
                <label htmlFor="home-new-task-input" className="sr-only">
                  Tambah tugas baru
                </label>
                <input
                  id="home-new-task-input"
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => {
                    setNewTaskTitle(e.target.value);
                    if (taskError) setTaskError(null);
                  }}
                  placeholder="Tambah tugas..."
                  className="flex-1 min-w-0 bg-transparent py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Tambah tugas"
                  title="Tambah"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {taskError && (
                <p role="alert" className="mt-1.5 text-xs text-[var(--accent-terracotta)]">
                  {taskError}
                </p>
              )}
            </form>

            {/* Task List */}
            {tasks.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-xs text-[var(--text-muted)]">Belum ada tugas.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {tasks.map((task) => {
                  const isFocusedStep = task.isCurrent && !task.completed;
                  return (
                    <li
                      key={task.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={task.completed}
                          aria-label={`Tandai selesai '${task.title}'`}
                          onClick={() => onToggleTaskComplete(task.id)}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                            task.completed
                              ? 'border-[var(--accent-focus-solid)] bg-[var(--accent-focus-solid)] text-white'
                              : isFocusedStep
                              ? 'border-[var(--accent-focus)] bg-transparent'
                              : 'border-[var(--border-hairline)] bg-transparent hover:border-[var(--accent-focus)]'
                          }`}
                        >
                          {task.completed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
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
                            aria-label={`Fokus pada '${task.title}'`}
                            title="Kerjakan sekarang"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-focus)] hover:bg-[var(--bg-subtle)] transition-colors"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          aria-label={`Hapus tugas '${task.title}'`}
                          title="Hapus"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Slim Progress Bar */}
          <div className="mt-8 pt-4 border-t border-[var(--border-hairline)] flex items-center gap-3">
            <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent-focus)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono text-xs tabular-nums font-medium text-[var(--text-secondary)] shrink-0">
              {progressPct}%
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
