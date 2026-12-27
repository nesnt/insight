import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  GripVertical,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  X,
} from 'lucide-react';
import { RuleCategory, RuleItem } from '../types/lensa';

interface RulesPrivacyViewProps {
  rules: RuleItem[];
  onAddRule: (category: RuleCategory, pattern: string, note: string) => void;
  onMoveRule: (id: string, targetCategory: RuleCategory) => void;
  onDeleteRule: (id: string) => void;
}

const COLUMNS: Array<{
  id: RuleCategory;
  title: string;
  systemNote: string;
  description: string;
  placeholder: string;
  accentClass: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'whitelist',
    title: 'Whitelist',
    systemNote: 'Langsung fokus · 0 ms',
    description:
      'Aplikasi atau judul jendela yang selalu dianggap Fokus tanpa memanggil AI (0 ms). Cocok untuk editor kode, terminal, atau dokumentasi kerja.',
    placeholder: 'Figma, Notion, docs.rs',
    accentClass: 'text-[var(--accent-focus)]',
    icon: ShieldCheck,
  },
  {
    id: 'blacklist',
    title: 'Blacklist',
    systemNote: 'Langsung distraksi · L1',
    description:
      'Aplikasi atau situs yang selalu dianggap Distraksi secara instan di Layer 1. Langsung memicu hitungan toleransi, pengingat overlay, dan auto-close.',
    placeholder: 'Steam, TikTok, Shorts',
    accentClass: 'text-[var(--accent-terracotta)]',
    icon: ShieldOff,
  },
  {
    id: 'privacy',
    title: 'Privasi',
    systemNote: 'Jeda sensor · tanpa AI',
    description:
      'Kata kunci sensitif (mis. OTP, Bank, Bitwarden, Incognito). Saat terdeteksi, sensor layar dijeda otomatis dan data tidak pernah dikirim ke AI.',
    placeholder: 'Incognito, OTP, Bank',
    accentClass: 'text-[var(--accent-privacy)]',
    icon: Lock,
  },
];

const CATEGORY_ORDER: RuleCategory[] = ['whitelist', 'blacklist', 'privacy'];

export const RulesPrivacyView: React.FC<RulesPrivacyViewProps> = ({
  rules,
  onAddRule,
  onMoveRule,
  onDeleteRule,
}) => {
  const [search, setSearch] = useState('');
  const [composerCol, setComposerCol] = useState<RuleCategory | null>(null);
  const [pattern, setPattern] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [draggedRuleId, setDraggedRuleId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<RuleCategory | null>(null);
  const [openInfoCol, setOpenInfoCol] = useState<RuleCategory | null>(null);

  useEffect(() => {
    if (!openInfoCol) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenInfoCol(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openInfoCol]);

  const openComposer = (col: RuleCategory) => {
    setComposerCol(col);
    setPattern('');
    setNote('');
    setFormError(null);
  };

  const handleSubmitCard = (e: React.FormEvent, category: RuleCategory) => {
    e.preventDefault();
    const cleaned = pattern.trim();
    if (!cleaned) {
      setFormError('Masukkan kata kunci atau nama aplikasi terlebih dahulu.');
      return;
    }

    const isDuplicate = rules.some(
      (r) =>
        r.category === category &&
        r.pattern.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (isDuplicate) {
      setFormError(`Kartu "${cleaned}" sudah ada di kolom ini.`);
      return;
    }

    onAddRule(category, cleaned, note.trim());
    setPattern('');
    setNote('');
    setFormError(null);
    setComposerCol(null);
  };

  const handleDropOnColumn = (e: React.DragEvent, targetCategory: RuleCategory) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData('text/plain') || draggedRuleId;
    if (droppedId) {
      onMoveRule(droppedId, targetCategory);
    }
    setDraggedRuleId(null);
    setDragOverCol(null);
  };

  const query = search.trim().toLowerCase();

  return (
    <div className="space-y-5 pb-28">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
          Layer 1
        </h2>

        <div className="relative shrink-0">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]"
          />
          <label htmlFor="kanban-rule-search" className="sr-only">
            Cari kartu aturan
          </label>
          <input
            id="kanban-rule-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kata kunci di semua kolom..."
            className="w-full md:w-64 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
          />
        </div>
      </section>

      <div
        data-testid="rules-kanban-board"
        className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start"
      >
        {COLUMNS.map((col) => {
          const Icon = col.icon;
          const colIndex = CATEGORY_ORDER.indexOf(col.id);
          const prevCategory = colIndex > 0 ? CATEGORY_ORDER[colIndex - 1] : null;
          const nextCategory =
            colIndex < CATEGORY_ORDER.length - 1 ? CATEGORY_ORDER[colIndex + 1] : null;

          const colRules = rules.filter((r) => {
            if (r.category !== col.id) return false;
            if (!query) return true;
            return (
              r.pattern.toLowerCase().includes(query) ||
              (r.note && r.note.toLowerCase().includes(query))
            );
          });

          const totalInCol = rules.filter((r) => r.category === col.id).length;
          const isDropActive = dragOverCol === col.id;

          return (
            <section
              key={col.id}
              aria-labelledby={`kanban-col-${col.id}`}
              data-testid={`kanban-col-${col.id}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverCol !== col.id) setDragOverCol(col.id);
              }}
              onDragLeave={() => {
                if (dragOverCol === col.id) setDragOverCol(null);
              }}
              onDrop={(e) => handleDropOnColumn(e, col.id)}
              className={`rounded-[6px] border transition-colors p-4 flex flex-col gap-3.5 ${
                isDropActive
                  ? 'border-[var(--accent-focus)] bg-[var(--bg-subtle)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]'
              }`}
            >
              <div className="pb-3 border-b border-[var(--border-hairline)] space-y-1.5 relative">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${col.accentClass}`} />
                    <h3
                      id={`kanban-col-${col.id}`}
                      className="text-sm font-semibold text-[var(--text-primary)] truncate"
                    >
                      {col.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenInfoCol((prev) => (prev === col.id ? null : col.id))
                      }
                      aria-label={`Deskripsi kolom ${col.title}`}
                      aria-expanded={openInfoCol === col.id}
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors"
                    >
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)] shrink-0">
                    {totalInCol}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {col.systemNote}
                </p>
                {openInfoCol === col.id && (
                  <div
                    role="note"
                    className="mt-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs text-[var(--text-secondary)] leading-relaxed shadow-sm flex items-start justify-between gap-2"
                  >
                    <p>{col.description}</p>
                    <button
                      type="button"
                      onClick={() => setOpenInfoCol(null)}
                      aria-label="Tutup deskripsi"
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 min-h-[120px]">
                {colRules.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border-hairline)] px-4 py-6 text-center">
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      {query
                        ? 'Tidak ada kartu yang cocok.'
                        : 'Belum ada kartu aturan di kolom ini.'}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Tambahkan kartu baru atau seret kartu dari kolom lain.
                    </p>
                  </div>
                ) : (
                  colRules.map((item) => {
                    const isDragging = draggedRuleId === item.id;
                    return (
                      <article
                        key={item.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedRuleId(item.id);
                          e.dataTransfer.setData('text/plain', item.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedRuleId(null);
                          setDragOverCol(null);
                        }}
                        className={`rounded-[4px] pixel-card bg-[var(--bg-surface)] p-3.5 transition-all cursor-grab active:cursor-grabbing ${
                          isDragging ? 'opacity-50' : 'hover:border-[var(--text-muted)]/60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <GripVertical
                              aria-hidden="true"
                              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]/70"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--text-primary)] leading-snug break-words">
                                {item.pattern}
                              </p>
                                {item.note && (
                                  <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-snug">
                                    {item.note}
                                  </p>
                                )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteRule(item.id)}
                            aria-label={`Hapus aturan '${item.pattern}'`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono text-[var(--text-muted)]">
                            Layer 1 · 0 ms
                          </span>

                          <div className="flex items-center gap-1">
                            {prevCategory && (
                              <button
                                type="button"
                                onClick={() => onMoveRule(item.id, prevCategory)}
                                aria-label={`Pindahkan '${item.pattern}' ke ${
                                  COLUMNS.find((c) => c.id === prevCategory)?.title
                                }`}
                                title={`← ${COLUMNS.find((c) => c.id === prevCategory)?.title}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                              >
                                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {nextCategory && (
                              <button
                                type="button"
                                onClick={() => onMoveRule(item.id, nextCategory)}
                                aria-label={`Pindahkan '${item.pattern}' ke ${
                                  COLUMNS.find((c) => c.id === nextCategory)?.title
                                }`}
                                title={`${COLUMNS.find((c) => c.id === nextCategory)?.title} →`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                              >
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {composerCol === col.id ? (
                <form
                  onSubmit={(e) => handleSubmitCard(e, col.id)}
                  className="rounded-xl border border-[var(--accent-focus)] bg-[var(--bg-surface)] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Kartu Baru · {col.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerCol(null);
                        setFormError(null);
                      }}
                      aria-label="Tutup formulir tambah kartu"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor={`pattern-input-${col.id}`}
                      className="sr-only"
                    >
                      Kata kunci untuk {col.title}
                    </label>
                    <input
                      id={`pattern-input-${col.id}`}
                      type="text"
                      value={pattern}
                      onChange={(e) => {
                        setPattern(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder={col.placeholder}
                      autoFocus
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`note-input-${col.id}`}
                      className="sr-only"
                    >
                      Catatan singkat (opsional)
                    </label>
                    <input
                      id={`note-input-${col.id}`}
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Catatan singkat (opsional)"
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-focus)]"
                    />
                  </div>

                  {formError && (
                    <p role="alert" className="text-[11px] text-[var(--accent-terracotta)]">
                      {formError}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="submit"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span>Simpan Kartu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setComposerCol(null);
                        setFormError(null);
                      }}
                      className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => openComposer(col.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg border border-dashed border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent-focus)] hover:bg-[var(--bg-surface)] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
