import React, { useEffect, useState } from 'react';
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
  Settings,
  SkipForward,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { PixelProgressRing } from './PixelProgressRing';
import { NumberInput } from './NumberInput';
import {
  AppSettings,
  FunnelDecision,
  GazeStatus,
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
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  gazeStatus?: GazeStatus;
  gazeAwayStreakSec?: number;
  gazeError?: string | null;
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
  onUpdateSettings,
  gazeStatus = 'off',
  gazeAwayStreakSec = 0,
  gazeError = null,
}) => {
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(target);
  const [targetError, setTargetError] = useState<string | null>(null);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);
  const [pomoSettingsOpen, setPomoSettingsOpen] = useState(false);

  useEffect(() => {
    if (!pomoSettingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPomoSettingsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pomoSettingsOpen]);

  const safeTotal = Math.max(1, pomodoroTotalSec);
  const elapsedRatio = Math.min(1, Math.max(0, 1 - pomodoroRemainingSec / safeTotal));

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
                {(settings.enableGazeDetection ?? false) && (
                  <span
                    title={gazeError || undefined}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                      gazeStatus === 'error'
                        ? 'border-[var(--accent-terracotta)]/40 text-[var(--accent-terracotta)]'
                        : gazeStatus === 'focused'
                        ? 'border-[var(--accent-focus)]/40 text-[var(--accent-focus)]'
                        : gazeStatus === 'looking_down' ||
                          gazeStatus === 'looking_away' ||
                          gazeStatus === 'no_face'
                        ? 'border-[var(--accent-amber)]/50 text-[var(--accent-amber)]'
                        : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
                    }`}
                  >
                    <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {gazeStatus === 'loading'
                        ? 'Kamera...'
                        : gazeStatus === 'focused'
                        ? 'Fokus'
                        : gazeStatus === 'looking_down'
                        ? `Menunduk ${gazeAwayStreakSec}d`
                        : gazeStatus === 'looking_away'
                        ? `Menoleh ${gazeAwayStreakSec}d`
                        : gazeStatus === 'no_face'
                        ? `Kosong ${gazeAwayStreakSec}d`
                        : gazeStatus === 'error'
                        ? 'Kamera err'
                        : 'Siaga'}
                    </span>
                  </span>
                )}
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

            {/* Pixelated Circular Timer + Quick Settings Trigger */}
            <div className="relative my-6 flex flex-col items-center justify-center">
              <button
                type="button"
                onClick={() => setPomoSettingsOpen(true)}
                aria-label="Atur durasi Pomodoro"
                title="Pengaturan Pomodoro"
                className="pixel-btn absolute right-0 top-0 inline-flex h-9 w-9 items-center justify-center rounded-[4px] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--accent-focus)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="relative flex items-center justify-center mt-2">
                <PixelProgressRing
                  elapsedRatio={elapsedRatio}
                  activeColor={
                    pomodoroPhase === 'focus'
                      ? 'var(--accent-focus)'
                      : 'var(--accent-amber)'
                  }
                  sizeClass="h-60 w-60"
                  segments={36}
                  radius={96}
                  blockSize={9}
                />

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  <span className="font-pixel text-[10px] tracking-tight text-[var(--text-muted)] inline-flex items-center gap-1.5">
                    {pomodoroPhase !== 'focus' ? (
                      <Coffee className="h-3.5 w-3.5 text-[var(--accent-amber)]" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 ${
                          pomodoroRunning ? 'bg-[var(--accent-focus)]' : 'bg-[var(--text-muted)]'
                        }`}
                      />
                    )}
                    <span>{PHASE_LABELS[pomodoroPhase]}</span>
                  </span>
                  <span
                    data-testid="home-pomodoro-clock"
                    className="mt-1.5 font-display text-5xl sm:text-[54px] font-bold tracking-tight tabular-nums text-[var(--text-primary)] leading-none"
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
                className="pixel-btn inline-flex h-11 w-11 items-center justify-center rounded-[4px] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onTogglePomodoro}
                aria-label={pomodoroRunning ? 'Jeda timer' : 'Lanjutkan timer'}
                title={pomodoroRunning ? 'Jeda' : 'Mulai'}
                className="pixel-btn inline-flex h-12 w-12 items-center justify-center rounded-[4px] bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] border-[var(--accent-focus-hover)] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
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
                className="pixel-btn inline-flex h-11 w-11 items-center justify-center rounded-[4px] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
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
                              className="h-2 w-2 bg-[var(--accent-focus)] shrink-0"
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

          {/* Segmented Pixel Progress Bar */}
          <div className="mt-8 pt-4 border-t border-[var(--border-hairline)] flex items-center gap-3">
            <div className="flex-1 h-2.5 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] overflow-hidden p-[1px]">
              <div
                className="h-full pixel-bar-fill text-[var(--accent-focus)] transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-pixel text-[10px] tabular-nums text-[var(--text-secondary)] shrink-0">
              {progressPct}%
            </span>
          </div>
        </section>
      </div>

      {/* Quick Pomodoro Settings Modal */}
      {pomoSettingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          data-testid="pomodoro-settings-modal-overlay"
        >
          <button
            type="button"
            aria-label="Tutup modal pengaturan Pomodoro"
            onClick={() => setPomoSettingsOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] cursor-default"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-pomo-modal-title"
            className="relative z-10 w-full max-w-sm rounded-[6px] pixel-card bg-[var(--bg-surface)] text-[var(--text-primary)] p-5 space-y-5"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-[var(--accent-focus)]" aria-hidden="true" />
                <h3
                  id="quick-pomo-modal-title"
                  className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Pomodoro
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPomoSettingsOpen(false)}
                aria-label="Tutup"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="quick-pomo-focus"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Fokus (mnt)
                </label>
                <NumberInput
                  id="quick-pomo-focus"
                  min={1}
                  max={120}
                  value={settings.pomodoroFocusMin}
                  onCommit={(next) => onUpdateSettings({ pomodoroFocusMin: next })}
                  className="w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-pomo-short"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Ist. Pendek (mnt)
                </label>
                <NumberInput
                  id="quick-pomo-short"
                  min={1}
                  max={30}
                  value={settings.pomodoroShortBreakMin}
                  onCommit={(next) => onUpdateSettings({ pomodoroShortBreakMin: next })}
                  className="w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-pomo-long"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Ist. Panjang (mnt)
                </label>
                <NumberInput
                  id="quick-pomo-long"
                  min={1}
                  max={60}
                  value={settings.pomodoroLongBreakMin}
                  onCommit={(next) => onUpdateSettings({ pomodoroLongBreakMin: next })}
                  className="w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-pomo-cycles"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Siklus
                </label>
                <NumberInput
                  id="quick-pomo-cycles"
                  min={1}
                  max={10}
                  value={settings.pomodoroCyclesBeforeLongBreak}
                  onCommit={(next) => onUpdateSettings({ pomodoroCyclesBeforeLongBreak: next })}
                  className="w-full rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    pomodoroFocusMin: 25,
                    pomodoroShortBreakMin: 5,
                    pomodoroLongBreakMin: 15,
                    pomodoroCyclesBeforeLongBreak: 4,
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Default</span>
              </button>

              <button
                type="button"
                onClick={() => setPomoSettingsOpen(false)}
                className="pixel-btn px-4 py-1.5 rounded-[4px] bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] border-[var(--accent-focus-hover)] text-white font-pixel text-[10px]"
              >
                SELESAI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
