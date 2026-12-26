import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FlaskConical,
  Loader2,
  Lock,
  Search,
  Sliders,
} from 'lucide-react';
import {
  ActivityClassification,
  AggregatedLogEntry,
  AppSettings,
  EscalationStage,
  FunnelDecision,
  WindowSample,
} from '../types/lensa';
import {
  EscalationComputation,
  formatDurationCompact,
  formatDurationHMS,
} from '../engine/funnel';
import { SIMULATOR_WINDOWS } from '../data/seed';

interface FocusDeskViewProps {
  target: string;
  sessionDescription: string;
  completedTasksCount: number;
  totalTasksCount: number;
  settings: AppSettings;
  focusSec: number;
  distractedSec: number;
  privacySec: number;
  activeWindow: WindowSample;
  decision: FunnelDecision;
  escalation: EscalationComputation;
  stageOverride: EscalationStage | null;
  isEvaluatingAi?: boolean;
  lastActionNotice: string | null;
  onAllowCurrentWindow15Min: () => void;
  logs: AggregatedLogEntry[];
  onSimulateWindow: (sample: WindowSample) => void;
  onSimulateEscalation: (stage: EscalationStage | null) => void;
  onOpenWorkSessions: () => void;
}

function getClassificationMeta(classification: ActivityClassification): {
  label: string;
  colorClass: string;
} {
  switch (classification) {
    case 'focus':
      return { label: 'Fokus', colorClass: 'text-[var(--accent-focus)]' };
    case 'distraction':
      return { label: 'Terdistraksi', colorClass: 'text-[var(--accent-terracotta)]' };
    case 'privacy':
      return { label: 'Jeda Privasi', colorClass: 'text-[var(--accent-privacy)]' };
    case 'break_paused':
      return { label: 'Dijeda (Istirahat)', colorClass: 'text-[var(--accent-focus)]' };
  }
}

export const FocusDeskView: React.FC<FocusDeskViewProps> = ({
  target,
  sessionDescription: _sessionDescription,
  completedTasksCount,
  totalTasksCount,
  settings,
  focusSec,
  distractedSec,
  privacySec,
  activeWindow,
  decision,
  escalation,
  stageOverride,
  isEvaluatingAi = false,
  lastActionNotice,
  onAllowCurrentWindow15Min,
  logs,
  onSimulateWindow,
  onSimulateEscalation,
  onOpenWorkSessions,
}) => {
  const [logFilter, setLogFilter] = useState<'all' | 'focus' | 'distraction' | 'privacy'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [simOpen, setSimOpen] = useState(false);
  const [customApp, setCustomApp] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const handleCustomWindowSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customApp.trim() || !customTitle.trim()) {
      setCustomError('Nama aplikasi dan judul jendela harus diisi untuk simulasi.');
      return;
    }
    setCustomError(null);
    onSimulateWindow({
      id: `custom-${Date.now()}`,
      label: customApp.trim(),
      appName: customApp.trim(),
      processName: `${customApp.trim().toLowerCase().replace(/\s+/g, '-')}.exe`,
      windowTitle: customTitle.trim(),
      processId: 9900,
      categoryHint: 'ambiguous',
    });
    setCustomApp('');
    setCustomTitle('');
  };

  const filteredLogs = logs.filter((entry) => {
    if (logFilter !== 'all' && entry.classification !== logFilter) return false;
    if (logSearch.trim()) {
      const q = logSearch.toLowerCase();
      return (
        entry.appName.toLowerCase().includes(q) ||
        entry.windowTitle.toLowerCase().includes(q) ||
        entry.layerLabel.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeMeta = getClassificationMeta(decision.classification);
  const activeStage = stageOverride ?? escalation.stage;

  return (
    <div className="pt-2 pb-28 space-y-8">
      {lastActionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pb-4 border-b border-[var(--border-hairline)] text-sm text-[var(--text-primary)] flex items-center gap-2.5"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-focus)]" />
          <span>{lastActionNotice}</span>
        </div>
      )}

      {/* 1. Penghitung Durasi Live (Pemantauan Sesi Aktif) */}
      <section
        aria-labelledby="live-duration-heading"
        className="pb-7 border-b border-[var(--border-hairline)] space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl space-y-1">
            <h2
              id="live-duration-heading"
              className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
            >
              {target}
            </h2>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
              {completedTasksCount}/{totalTasksCount} tugas
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWorkSessions}
            aria-label="Kelola sesi dan daftar kerja"
            title="Sesi & Tugas"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--accent-focus)] hover:bg-[var(--bg-subtle)] shrink-0"
          >
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-5 sm:gap-y-0 sm:divide-x divide-[var(--border-hairline)]">
          <div className="sm:pr-6">
            <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
              <span>Fokus</span>
            </p>
            <p
              data-testid="counter-focus"
              className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[var(--accent-focus)]"
            >
              {formatDurationHMS(focusSec)}
            </p>
          </div>
          <div className="sm:px-6">
            <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" aria-hidden="true" />
              <span>Distraksi</span>
            </p>
            <p
              data-testid="counter-distracted"
              className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[var(--accent-terracotta)]"
            >
              {formatDurationHMS(distractedSec)}
            </p>
          </div>
          <div className="sm:pl-6">
            <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-[var(--accent-privacy)]" aria-hidden="true" />
              <span>Privasi</span>
            </p>
            <p
              data-testid="counter-privacy"
              className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[var(--accent-privacy)]"
            >
              {formatDurationHMS(privacySec)}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Monitor Jendela Aktif & 3-Layer Funnel */}
      <section
        aria-labelledby="monitor-heading"
        className="pb-7 border-b border-[var(--border-hairline)] space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="monitor-heading"
            className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
          >
            Jendela Aktif
          </h2>
          <div className="flex items-center gap-2 text-xs">
            {isEvaluatingAi ? (
              <span className="font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-focus)]" />
                <span>Mengevaluasi konteks AI...</span>
              </span>
            ) : (
              <>
                <span className={`font-semibold flex items-center gap-1 ${activeMeta.colorClass}`}>
                  {decision.classification === 'privacy' ? (
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                  ) : decision.classification === 'distraction' ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span data-testid="active-window-status">{activeMeta.label}</span>
                </span>
                <span aria-hidden="true" className="text-[var(--text-muted)]">
                  ·
                </span>
                <span className="font-mono text-[var(--text-secondary)]">
                  {decision.layerLabel}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-1.5">
            <p className="text-xs text-[var(--text-muted)]">Aplikasi & proses aktif</p>
            <p className="text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-snug">
              {activeWindow.appName}{' '}
              <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                ({activeWindow.processName})
              </span>
            </p>
            <p
              data-testid="active-window-title"
              className="text-sm text-[var(--text-secondary)] break-words"
            >
              {activeWindow.windowTitle}
            </p>
          </div>

          <div className="lg:col-span-6 lg:pl-6 lg:border-l lg:border-[var(--border-hairline)] space-y-1.5">
            <p className="text-xs text-[var(--text-muted)]">Alasan keputusan</p>
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              {decision.reason}
            </p>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
              Latensi: {decision.latencyMs} ms · Token:{' '}
              {decision.inputTokens + decision.outputTokens}
              {decision.cacheHit ? ' · Cache hit 20m' : ''}
              {decision.pHashReused ? ' · pHash 8×8 identik' : ''}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Progres Masa Toleransi ({settings.gracePeriodSec} detik)</span>
            </span>
            <span className="font-mono tabular-nums text-[var(--text-primary)] font-medium">
              {decision.classification !== 'distraction'
                ? 'Aman'
                : activeStage === 'grace'
                ? `${escalation.graceRemainingSec}d tersisa`
                : activeStage === 'stage1'
                ? 'Tahap 1 · Pengingat Halus'
                : activeStage === 'stage2'
                ? 'Tahap 2 · Kartu Interaktif'
                : 'Tahap 3 · Durasi Berlebih'}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Progres masa toleransi distraksi"
            aria-valuenow={
              decision.classification === 'distraction'
                ? activeStage === 'grace'
                  ? escalation.graceProgressPercent
                  : 100
                : 0
            }
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                activeStage === 'stage3'
                  ? 'bg-[var(--accent-terracotta)]'
                  : decision.classification === 'distraction'
                  ? 'bg-[var(--accent-amber)]'
                  : 'bg-[var(--accent-focus)]'
              }`}
              style={{
                width: `${
                  decision.classification === 'distraction'
                    ? activeStage === 'grace'
                      ? escalation.graceProgressPercent
                      : 100
                    : 0
                }%`,
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-[var(--text-muted)]">
              Salah deteksi konteks pada jendela ini?
            </span>
            <button
              type="button"
              onClick={onAllowCurrentWindow15Min}
              disabled={decision.classification === 'privacy'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                decision.classification === 'privacy'
                  ? 'text-[var(--text-muted)] opacity-50 cursor-not-allowed'
                  : 'text-[var(--accent-focus)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Izinkan Jendela Ini 15 Menit</span>
            </button>
          </div>
        </div>

        {/* 3-Layer Funnel Step Strip */}
        <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-5 text-xs">
          {[
            {
              badge: 'L1',
              title: 'Lokal & Cache',
              desc: '0 ms · 20m TTL',
              active: decision.layerBadge === 'L1',
            },
            {
              badge: 'L2',
              title: 'Teks / Heuristik',
              desc: 'JSON · 4 riwayat',
              active: decision.layerBadge === 'L2',
            },
            {
              badge: 'L3',
              title: 'Visual RAM',
              desc: '1024px · pHash 8×8',
              active: decision.layerBadge === 'L3',
            },
          ].map((step) => (
            <div
              key={step.badge}
              className={`pt-3 border-t-2 transition-colors ${
                step.active
                  ? 'border-[var(--accent-focus)] text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-muted)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-semibold ${
                    step.active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {step.badge}. {step.title}
                </span>
                {step.active && (
                  <span className="font-mono text-[11px] font-medium text-[var(--accent-focus)]">
                    Aktif
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-snug">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Panel Uji Simulasi Sensor & Eskalasi */}
      <section
        aria-labelledby="sim-accordion-heading"
        className="pb-7 border-b border-[var(--border-hairline)]"
      >
        <button
          id="sim-accordion-heading"
          type="button"
          aria-expanded={simOpen}
          aria-controls="sim-accordion-panel"
          onClick={() => setSimOpen((prev) => !prev)}
          className="w-full py-1 flex items-center justify-between gap-4 text-left group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <FlaskConical className="h-4 w-4 shrink-0 text-[var(--accent-focus)]" />
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)] group-hover:text-[var(--accent-focus)] transition-colors">
                Simulasi Sensor
              </h2>
            </div>
          </div>
          {simOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          )}
        </button>

        {simOpen && (
          <div id="sim-accordion-panel" className="pt-5 space-y-5">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-2.5">
                1. Simulasikan perpindahan jendela aktif (Sensor Rust 2 detik)
              </p>
              <div className="flex flex-wrap gap-2">
                {SIMULATOR_WINDOWS.map((sample) => {
                  const isCurrent =
                    activeWindow.appName === sample.appName &&
                    activeWindow.windowTitle === sample.windowTitle;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => onSimulateWindow(sample)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                        isCurrent
                          ? 'bg-[var(--accent-focus-solid)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {sample.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border-hairline)]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  2. Uji tampilan eskalasi Floating Overlay secara langsung
                </p>
                {stageOverride && (
                  <button
                    type="button"
                    onClick={() => onSimulateEscalation(null)}
                    className="text-xs font-medium text-[var(--accent-focus)] hover:underline"
                  >
                    Kembalikan ke mode otomatis
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'none', label: 'Normal (Tembus Klik)' },
                    { id: 'grace', label: 'Masa Toleransi' },
                    { id: 'stage1', label: 'Tahap 1 (< 3m)' },
                    { id: 'stage2', label: 'Tahap 2 (3–5m Interaktif)' },
                    { id: 'stage3', label: 'Tahap 3 (5m+ & Auto-Close)' },
                  ] as Array<{ id: EscalationStage; label: string }>
                ).map((item) => {
                  const active = activeStage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSimulateEscalation(item.id === 'none' ? null : item.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                        active
                          ? item.id === 'stage3'
                            ? 'bg-[var(--accent-terracotta)] text-white'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={handleCustomWindowSubmit}
              className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5"
            >
              <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>3. Uji judul jendela kustom lewat 3-Layer Funnel</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <label htmlFor="sim-custom-app" className="sr-only">
                  Nama Aplikasi Simulasi
                </label>
                <input
                  id="sim-custom-app"
                  type="text"
                  value={customApp}
                  onChange={(e) => {
                    setCustomApp(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  placeholder="Nama aplikasi (mis. Google Chrome)"
                  className="sm:col-span-4 border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
                <label htmlFor="sim-custom-title" className="sr-only">
                  Judul Jendela Simulasi
                </label>
                <input
                  id="sim-custom-title"
                  type="text"
                  value={customTitle}
                  onChange={(e) => {
                    setCustomTitle(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  placeholder="Judul (mis. Bank Mandiri: OTP Login)"
                  className="sm:col-span-6 border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap"
                >
                  Uji Jendela
                </button>
              </div>
              {customError && (
                <p role="alert" className="text-xs text-[var(--accent-terracotta)]">
                  {customError}
                </p>
              )}
            </form>
          </div>
        )}
      </section>

      {/* 4. Aliran Jendela Teragregasi */}
      <section aria-labelledby="log-stream-heading" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2
              id="log-stream-heading"
              className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
            >
              Log Aktivitas
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div
              role="group"
              aria-label="Filter status log jendela"
              className="flex items-center gap-4 border-b border-[var(--border-hairline)]"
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

            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]"
              />
              <label htmlFor="log-search-input" className="sr-only">
                Cari log jendela
              </label>
              <input
                id="log-search-input"
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Cari aplikasi atau judul..."
                className="w-48 border-b border-[var(--border-hairline)] bg-transparent pl-5 pr-1 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
              />
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-10 text-center border-t border-[var(--border-hairline)]">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Belum ada aktivitas yang cocok dengan filter ini.
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Ubah kata kunci pencarian atau pilih filter Semua untuk melihat seluruh aliran jendela.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[var(--border-hairline)] text-xs font-medium text-[var(--text-muted)]">
                  <th className="py-2.5 pr-4">Aplikasi & Judul Jendela</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Keputusan</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Layer</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Pindah</th>
                  <th className="py-2.5 pl-4 text-right whitespace-nowrap">Total Durasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                {filteredLogs.map((entry) => {
                  const meta = getClassificationMeta(entry.classification);
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-[var(--bg-subtle)]/35 transition-colors"
                    >
                      <td className="py-3.5 pr-4 max-w-md">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {entry.appName}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] truncate">
                          {entry.windowTitle}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs font-medium">
                        <span className={meta.colorClass}>{meta.label}</span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs text-[var(--text-secondary)]">
                        <span className="font-mono font-medium text-[var(--text-primary)]">
                          {entry.layerBadge}
                        </span>
                        <span aria-hidden="true" className="mx-1 text-[var(--text-muted)]">
                          ·
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {entry.layerLabel.replace(/^Layer \d · /, '')}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                        {entry.switchCount}×
                      </td>
                      <td className="py-3.5 pl-4 text-right font-mono text-xs font-medium tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        {formatDurationCompact(entry.durationSec)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
