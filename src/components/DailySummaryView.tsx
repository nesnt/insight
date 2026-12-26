import React from 'react';
import { AlertTriangle, BookmarkCheck, Eye, Lock, Target, Trash2 } from 'lucide-react';
import { DailySummaryMetrics, SessionRecord } from '../types/lensa';
import { formatDurationCompact } from '../engine/funnel';

interface DailySummaryViewProps {
  metrics: DailySummaryMetrics;
  sessions: SessionRecord[];
  onSaveCurrentSession: () => void;
  onDeleteSession: (id: string) => void;
}

export const DailySummaryView: React.FC<DailySummaryViewProps> = ({
  metrics,
  sessions,
  onSaveCurrentSession,
  onDeleteSession,
}) => {
  return (
    <div className="pt-2 pb-28 space-y-9">
      {/* KPI Strip (4 metrik utama langsung di canvas tanpa card) */}
      <section
        aria-label="Ringkasan produktivitas hari ini"
        className="pb-7 border-b border-[var(--border-hairline)] grid grid-cols-2 lg:grid-cols-4 gap-y-6 lg:gap-y-0 lg:divide-x divide-[var(--border-hairline)]"
      >
        <div className="pr-4 lg:pr-6">
          <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Target className="h-3.5 w-3.5 text-[var(--accent-focus)]" aria-hidden="true" />
            <span>Skor</span>
          </p>
          <p
            data-testid="daily-focus-score"
            className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--accent-focus)]"
          >
            {metrics.focusScorePercent}%
          </p>
        </div>

        <div className="pl-4 lg:px-6">
          <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Fokus</span>
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDurationCompact(metrics.totalFocusSec)}
          </p>
        </div>

        <div className="pr-4 lg:px-6">
          <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" aria-hidden="true" />
            <span>Distraksi</span>
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--accent-terracotta)]">
            {formatDurationCompact(metrics.totalDistractedSec)}
          </p>
        </div>

        <div className="pl-4 lg:pl-6">
          <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[var(--accent-privacy)]" aria-hidden="true" />
            <span>Privasi</span>
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[var(--accent-privacy)]">
            {formatDurationCompact(metrics.totalPrivacySec)}
          </p>
        </div>
      </section>

      {/* Top Distracting Apps Today */}
      <section
        aria-labelledby="top-distractors-heading"
        className="pb-7 border-b border-[var(--border-hairline)]"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <h2
            id="top-distractors-heading"
            className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
          >
            Distraksi Terbanyak
          </h2>
        </div>

        {metrics.topDistractingApps.length === 0 ? (
          <p className="py-6 text-sm text-[var(--text-muted)] text-center">
            Belum ada aplikasi pengganggu yang tercatat hari ini. Pertahankan fokus Anda!
          </p>
        ) : (
          <div className="space-y-4">
            {metrics.topDistractingApps.map((item) => (
              <div key={item.appName} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-[var(--text-primary)] truncate">
                    {item.appName}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] shrink-0">
                    {formatDurationCompact(item.durationSec)} · {item.sharePercent}%
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] overflow-hidden p-[1px]">
                  <div
                    className="h-full pixel-bar-fill text-[var(--accent-terracotta)]"
                    style={{ width: `${Math.max(6, item.sharePercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Riwayat Sesi Tersimpan */}
      <section aria-labelledby="session-history-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="session-history-heading"
            className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
          >
            Riwayat
          </h2>
          <button
            type="button"
            onClick={onSaveCurrentSession}
            aria-label="Simpan sesi aktif ke riwayat"
            title="Simpan Sesi"
            className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
          >
            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Simpan</span>
          </button>
        </div>

        {sessions.length === 0 ? (
          <div className="py-10 text-center border-t border-[var(--border-hairline)]">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Belum ada riwayat sesi tersimpan.
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Selesaikan sesi kerja di Meja Fokus atau klik tombol di atas untuk mencatat sesi saat ini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[var(--border-hairline)] text-xs font-medium text-[var(--text-muted)]">
                  <th className="py-2.5 pr-4">Sesi Kerja</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Waktu</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Fokus</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Distraksi</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Skor</th>
                  <th className="py-2.5 pl-4 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                {sessions.map((session) => {
                  const denom = session.focusSec + session.distractedSec;
                  const score = denom > 0 ? Math.round((session.focusSec / denom) * 100) : 100;
                  return (
                    <tr
                      key={session.id}
                      className="hover:bg-[var(--bg-subtle)]/35 transition-colors"
                    >
                      <td className="py-3.5 pr-4 max-w-md space-y-0.5">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          {session.target}
                        </p>
                        {session.description && (
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                            {session.description}
                          </p>
                        )}
                        <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                          {session.totalTasks !== undefined
                            ? `${session.completedTasks ?? 0}/${session.totalTasks} tugas selesai · `
                            : ''}
                          {session.completedCycles} siklus Pomodoro · Privasi{' '}
                          {formatDurationCompact(session.privacySec)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {session.startedAt} – {session.endedAt}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[var(--accent-focus)] whitespace-nowrap">
                        {formatDurationCompact(session.focusSec)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums text-[var(--accent-terracotta)] whitespace-nowrap">
                        {formatDurationCompact(session.distractedSec)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        {score}%
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteSession(session.id)}
                          aria-label={`Hapus sesi '${session.target}'`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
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
