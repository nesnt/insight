import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  ListChecks,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { WorkSession } from '../types/lensa';
import { getSessionProgress } from '../engine/sessions';

interface WorkSessionsViewProps {
  workSessions: WorkSession[];
  activeSessionId: string;
  onSelectActiveSession: (sessionId: string) => void;
  onCreateWorkSession: (input: {
    title: string;
    description: string;
    initialTaskTitle?: string;
  }) => string;
  onDeleteWorkSession: (sessionId: string) => void;
  onAddTaskToSession: (sessionId: string, title: string) => void;
  onToggleTaskInSession: (sessionId: string, taskId: string) => void;
  onSetCurrentTaskInSession: (sessionId: string, taskId: string) => void;
  onDeleteTaskInSession: (sessionId: string, taskId: string) => void;
  onOpenFocusDesk: () => void;
}

export const WorkSessionsView: React.FC<WorkSessionsViewProps> = ({
  workSessions,
  activeSessionId,
  onSelectActiveSession,
  onCreateWorkSession,
  onDeleteWorkSession,
  onAddTaskToSession,
  onToggleTaskInSession,
  onSetCurrentTaskInSession,
  onDeleteTaskInSession,
  onOpenFocusDesk,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState<'all' | 'active' | 'done'>('all');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [taskError, setTaskError] = useState<string | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDescription, setSessionDescription] = useState('');
  const [initialTaskTitle, setInitialTaskTitle] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  const selectedSession =
    selectedSessionId !== null
      ? workSessions.find((s) => s.id === selectedSessionId) ?? null
      : null;

  useEffect(() => {
    if (selectedSessionId && !workSessions.some((s) => s.id === selectedSessionId)) {
      setSelectedSessionId(null);
    }
  }, [selectedSessionId, workSessions]);

  useEffect(() => {
    if (!selectedSession) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSessionId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedSession]);

  const totalTasks = workSessions.reduce((sum, s) => sum + s.tasks.length, 0);
  const totalCompletedTasks = workSessions.reduce(
    (sum, s) => sum + s.tasks.filter((t) => t.completed).length,
    0
  );

  const handleOpenCardModal = (sessionId: string) => {
    setFeedbackNotice(null);
    setTaskError(null);
    setNewTaskTitle('');
    setTaskFilter('all');
    setSelectedSessionId(sessionId);
  };

  const handleCloseModal = () => {
    setSelectedSessionId(null);
    setTaskError(null);
    setNewTaskTitle('');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = sessionTitle.trim();
    const cleanedDesc = sessionDescription.trim();
    if (!cleanedTitle) {
      setCreateError('Tuliskan judul sesi kerja terlebih dahulu.');
      return;
    }
    if (!cleanedDesc) {
      setCreateError('Tuliskan deskripsi singkat untuk menjelaskan tujuan sesi ini.');
      return;
    }
    setCreateError(null);
    const createdId = onCreateWorkSession({
      title: cleanedTitle,
      description: cleanedDesc,
      initialTaskTitle: initialTaskTitle.trim() || undefined,
    });
    setSessionTitle('');
    setSessionDescription('');
    setInitialTaskTitle('');
    setShowCreateForm(false);
    setSelectedSessionId(createdId);
    setTaskFilter('all');
    setFeedbackNotice(`Sesi "${cleanedTitle}" berhasil dibuat.`);
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    const cleaned = newTaskTitle.trim();
    if (!cleaned) {
      setTaskError('Masukkan nama tugas yang ingin ditambahkan ke sesi ini.');
      return;
    }
    setTaskError(null);
    onAddTaskToSession(selectedSession.id, cleaned);
    setNewTaskTitle('');
  };

  const handleActivateSelected = (session: WorkSession) => {
    onSelectActiveSession(session.id);
    setFeedbackNotice(
      `Sesi "${session.title}" kini menjadi sesi aktif di Home dan Meja Fokus.`
    );
  };

  const handleDeleteSessionClick = (session: WorkSession) => {
    onDeleteWorkSession(session.id);
    setSelectedSessionId(null);
    setFeedbackNotice(`Sesi "${session.title}" dihapus dari daftar.`);
  };

  const filteredTasks = selectedSession
    ? selectedSession.tasks.filter((task) => {
        if (taskFilter === 'active') return !task.completed;
        if (taskFilter === 'done') return task.completed;
        return true;
      })
    : [];

  const selectedProgress = selectedSession ? getSessionProgress(selectedSession) : null;

  return (
    <div className="pt-1 pb-28 space-y-7">
      {/* 1. Judul & Deskripsi Singkat */}
      <section
        aria-labelledby="sessions-intro-heading"
        className="pb-5 border-b border-[var(--border-hairline)] space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] font-mono tabular-nums">
            <h2 id="sessions-intro-heading" className="sr-only">
              Daftar Sesi Kerja
            </h2>
            <span>{workSessions.length} sesi</span>
            <span aria-hidden="true">·</span>
            <span>{totalCompletedTasks}/{totalTasks} tugas</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setCreateError(null);
            }}
            aria-expanded={showCreateForm}
            className="inline-flex h-9 items-center justify-center gap-1.5 px-3.5 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
          >
            {showCreateForm ? (
              <>
                <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Tutup</span>
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Baru</span>
              </>
            )}
          </button>
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            data-testid="create-session-form"
            className="pt-4 border-t border-[var(--border-hairline)] space-y-3.5 max-w-2xl"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="new-session-title-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Judul Sesi Kerja
              </label>
              <input
                id="new-session-title-input"
                type="text"
                value={sessionTitle}
                onChange={(e) => {
                  setSessionTitle(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Contoh: Penyusunan Arsitektur API v2"
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-session-desc-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Deskripsi Singkat
              </label>
              <textarea
                id="new-session-desc-input"
                rows={2}
                value={sessionDescription}
                onChange={(e) => {
                  setSessionDescription(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Jelaskan secara singkat fokus utama atau hasil yang ingin dicapai pada sesi ini..."
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-session-first-task-input"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Tugas Pertama (opsional)
              </label>
              <input
                id="new-session-first-task-input"
                type="text"
                value={initialTaskTitle}
                onChange={(e) => setInitialTaskTitle(e.target.value)}
                placeholder="Contoh: Tulis kontrak skema autentikasi token"
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
              />
            </div>

            {createError && (
              <p role="alert" className="text-xs text-[var(--accent-terracotta)]">
                {createError}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>Buat Sesi</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreateForm(false);
                  setCreateError(null);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {feedbackNotice && (
          <p role="status" className="text-xs font-medium text-[var(--accent-focus)]">
            {feedbackNotice}
          </p>
        )}
      </section>

      {/* 2. Menu Sesi Tersedia dalam Bentuk Card per Sesi */}
      <section aria-labelledby="available-sessions-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 id="available-sessions-heading" className="sr-only">
            Sesi Tersedia
          </h3>
        </div>

        {workSessions.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center space-y-3">
            <p className="text-base font-semibold text-[var(--text-primary)]">
              Belum ada sesi kerja yang tersedia.
            </p>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              Buat sesi kerja pertama Anda lalu tambahkan daftar tugas yang perlu diselesaikan.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Sesi Pertama</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="session-cards-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch"
          >
            {workSessions.map((session) => {
              const isActive = session.id === activeSessionId;
              const isSelected = session.id === selectedSessionId;
              const progress = getSessionProgress(session);

              return (
                <article key={session.id} className="flex">
                  <button
                    type="button"
                    onClick={() => handleOpenCardModal(session.id)}
                    aria-haspopup="dialog"
                    aria-expanded={isSelected}
                    data-testid={`session-card-${session.id}`}
                    className={`group w-full text-left flex flex-col justify-between rounded-[6px] pixel-card p-5 transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                      isActive
                        ? 'border-[var(--accent-focus)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]/70'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 ${
                              isActive
                                ? 'bg-[var(--accent-focus)]'
                                : 'bg-[var(--border-hairline)]'
                            }`}
                          />
                          <span
                            className={
                              isActive
                                ? 'font-semibold text-[var(--accent-focus)]'
                                : 'font-medium text-[var(--text-muted)]'
                            }
                          >
                            {isActive ? 'Aktif' : 'Siaga'}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-muted)]">
                          {progress.completed}/{progress.total}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h4 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight leading-snug text-[var(--text-primary)]">
                          {session.title}
                        </h4>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                          {session.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 pt-3.5 border-t border-[var(--border-hairline)] space-y-2.5">
                      <div className="h-2 w-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] overflow-hidden p-[1px]">
                        <div
                          className="h-full pixel-bar-fill text-[var(--accent-focus)] transition-all duration-200"
                          style={{ width: `${progress.percent}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-secondary)] group-hover:text-[var(--accent-focus)] transition-colors">
                        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                          <ListChecks className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{progress.total}</span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Modal Detail Pekerjaan & Daftar Tugas Sesi */}
      {selectedSession && selectedProgress && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          data-testid="selected-session-tasks-modal-overlay"
        >
          <button
            type="button"
            aria-label="Tutup modal latar belakang"
            onClick={handleCloseModal}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] cursor-default"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="opened-session-heading"
            id="selected-session-tasks-panel"
            data-testid="selected-session-tasks-modal"
            className="relative z-10 w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl overflow-hidden"
          >
            <div className="px-6 pt-5 pb-4 border-b border-[var(--border-hairline)] space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-[var(--text-muted)]">Detail Sesi Kerja</span>
                    <span aria-hidden="true" className="text-[var(--text-muted)]">
                      ·
                    </span>
                    <span
                      className={
                        selectedSession.id === activeSessionId
                          ? 'font-semibold text-[var(--accent-focus)]'
                          : 'text-[var(--text-muted)]'
                      }
                    >
                      {selectedSession.id === activeSessionId
                        ? 'Sedang aktif di Home & Meja Fokus'
                        : 'Belum diaktifkan'}
                    </span>
                  </div>
                  <h3
                    id="opened-session-heading"
                    className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] leading-snug"
                  >
                    {selectedSession.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {selectedSession.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label="Tutup modal daftar tugas"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">
                    Progres daftar pekerjaan sesi ini
                  </span>
                  <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
                    {selectedProgress.completed}/{selectedProgress.total} selesai (
                    {selectedProgress.percent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent-focus)] transition-all duration-200"
                    style={{ width: `${selectedProgress.percent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
              <div
                role="group"
                aria-label="Filter daftar tugas sesi"
                className="flex items-center gap-5 border-b border-[var(--border-hairline)]"
              >
                {(
                  [
                    { id: 'all', label: `Semua (${selectedSession.tasks.length})` },
                    {
                      id: 'active',
                      label: `Belum Selesai (${
                        selectedSession.tasks.filter((t) => !t.completed).length
                      })`,
                    },
                    {
                      id: 'done',
                      label: `Selesai (${
                        selectedSession.tasks.filter((t) => t.completed).length
                      })`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = taskFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTaskFilter(tab.id)}
                      aria-pressed={active}
                      className={`relative pb-2 text-xs font-medium transition-colors whitespace-nowrap ${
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

              <form onSubmit={handleAddTaskSubmit}>
                <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] focus-within:border-[var(--accent-focus)] transition-colors pb-1.5">
                  <label htmlFor="selected-session-new-task" className="sr-only">
                    Tambahkan tugas baru untuk sesi ini
                  </label>
                  <input
                    id="selected-session-new-task"
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => {
                      setNewTaskTitle(e.target.value);
                      if (taskError) setTaskError(null);
                    }}
                    placeholder="Tambahkan tugas atau langkah kerja baru..."
                    className="flex-1 min-w-0 bg-transparent py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>Tambah Tugas</span>
                  </button>
                </div>
                {taskError && (
                  <p role="alert" className="mt-1.5 text-xs text-[var(--accent-terracotta)]">
                    {taskError}
                  </p>
                )}
              </form>

              {filteredTasks.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-[var(--text-muted)]">
                    {selectedSession.tasks.length === 0
                      ? 'Belum ada tugas di sesi ini. Tambahkan langkah kerja pertama Anda di atas.'
                      : 'Tidak ada tugas yang cocok dengan filter ini.'}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {filteredTasks.map((task) => {
                    const isFocusedStep = task.isCurrent && !task.completed;
                    return (
                      <li
                        key={task.id}
                        className="py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={task.completed}
                            aria-label={`Tandai selesai '${task.title}'`}
                            onClick={() => onToggleTaskInSession(selectedSession.id, task.id)}
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              task.completed
                                ? 'border-[var(--accent-focus-solid)] bg-[var(--accent-focus-solid)] text-white'
                                : isFocusedStep
                                ? 'border-[var(--accent-focus)] bg-transparent'
                                : 'border-[var(--border-hairline)] bg-transparent hover:border-[var(--accent-focus)]'
                            }`}
                          >
                            {task.completed && <Check className="h-3.5 w-3.5" />}
                          </button>

                          <div className="min-w-0 flex-1">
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
                            {isFocusedStep && (
                              <p className="mt-0.5 text-xs font-medium text-[var(--accent-focus)]">
                                Prioritas utama pada sesi ini
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!task.completed && !task.isCurrent && (
                            <button
                              type="button"
                              onClick={() =>
                                onSetCurrentTaskInSession(selectedSession.id, task.id)
                              }
                              className="px-2.5 py-1 rounded-md text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                            >
                              Kerjakan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onDeleteTaskInSession(selectedSession.id, task.id)
                            }
                            aria-label={`Hapus tugas '${task.title}'`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors"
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

            <div className="px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleDeleteSessionClick(selectedSession)}
                aria-label={`Hapus sesi '${selectedSession.title}'`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>Hapus Sesi</span>
              </button>

              <div className="flex items-center gap-2">
                {selectedSession.id !== activeSessionId ? (
                  <button
                    type="button"
                    onClick={() => handleActivateSelected(selectedSession)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Aktifkan Sesi Ini</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseModal();
                      onOpenFocusDesk();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-[var(--accent-focus)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                  >
                    <span>Pantau di Meja Fokus</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
