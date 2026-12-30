import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  AIProviderId,
  AppSettings,
  SettingsSubTab,
  TempAllowEntry,
  TokenUsage,
} from '../types/lensa';
import { AI_PROVIDER_MODELS } from '../data/seed';
import { PROTECTED_WINDOWS_PROCESSES } from '../engine/funnel';
import { testAiConnection } from '../services/aiClient';
import { NumberInput } from './NumberInput';

interface SettingsViewProps {
  activeSubTab: SettingsSubTab;
  onSelectSubTab: (subTab: SettingsSubTab) => void;
  settings: AppSettings;
  tokenUsage: TokenUsage;
  tempAllows: TempAllowEntry[];
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onResetTokenUsage: () => void;
  onRevokeTempAllow: (key: string) => void;
  onClearAllTempAllows: () => void;
  onExportData: () => unknown;
  onImportData: (raw: unknown) => Promise<{ ok: boolean; message: string }>;
}

interface ConnectionTestState {
  status: 'idle' | 'testing' | 'success' | 'error';
  message: string;
  detail?: string;
  availableModels?: string[];
}

const SUB_TABS: Array<{
  id: SettingsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ai', label: 'AI', icon: Cpu },
  { id: 'pomodoro', label: 'Pomodoro', icon: Clock },
  { id: 'permissions', label: 'Izin', icon: ShieldCheck },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  activeSubTab,
  onSelectSubTab,
  settings,
  tokenUsage,
  tempAllows,
  onUpdateSettings,
  onResetTokenUsage,
  onRevokeTempAllow,
  onClearAllTempAllows,
  onExportData,
  onImportData,
}) => {
  const [connTest, setConnTest] = useState<ConnectionTestState>({
    status: 'idle',
    message: '',
  });
  const [showApiKey, setShowApiKey] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportClick = () => {
    try {
      const payload = onExportData();
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lensa-fokus-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupNotice({ ok: true, message: 'Backup JSON berhasil diekspor.' });
    } catch {
      setBackupNotice({ ok: false, message: 'Gagal mengekspor data.' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = await onImportData(parsed);
      setBackupNotice(result);
    } catch {
      setBackupNotice({ ok: false, message: 'File JSON tidak dapat dibaca.' });
    }
  };

  const providerConfig = AI_PROVIDER_MODELS[settings.aiProvider];

  const handleProviderChange = (provider: AIProviderId) => {
    const firstModel = AI_PROVIDER_MODELS[provider].models[0].id;
    onUpdateSettings({
      aiProvider: provider,
      aiModel: firstModel,
    });
    setConnTest({ status: 'idle', message: '' });
  };

  const handleTestConnection = async () => {
    setConnTest({ status: 'testing', message: 'Menghubungkan ke penyedia AI...' });
    try {
      const result = await testAiConnection(settings);
      setConnTest({
        status: result.ok ? 'success' : 'error',
        message: result.message,
        detail: result.detail,
        availableModels: result.availableModels,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.';
      setConnTest({
        status: 'error',
        message: 'Koneksi AI terkendala',
        detail: msg,
      });
    }
  };

  const activeAllows = tempAllows.filter((entry) => entry.expiresAtMs > Date.now());

  return (
    <div className="pt-2 pb-28 grid grid-cols-1 lg:grid-cols-12 gap-y-8 lg:gap-y-0 items-start">
      {/* Persistent Submenu Selector */}
      <nav
        aria-label="Submenu Pengaturan"
        data-testid="settings-submenu-nav"
        className="lg:col-span-3 lg:pr-8 lg:border-r lg:border-[var(--border-hairline)] pb-6 lg:pb-0 border-b lg:border-b-0 border-[var(--border-hairline)] space-y-1 lg:sticky lg:top-20"
      >
        <p className="pb-2 text-xs font-medium text-[var(--text-muted)]">
          Kategori
        </p>
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSubTab(tab.id)}
              aria-current={isSelected ? 'page' : undefined}
              className={`relative w-full text-left flex items-center gap-2.5 px-2.5 py-2.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                isSelected
                  ? 'bg-[var(--bg-subtle)]/75 text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/40'
              }`}
            >
              <Icon
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 ${
                  isSelected ? 'text-[var(--accent-focus)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                {tab.label}
              </span>
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="hidden lg:block absolute right-0 top-1/2 -translate-y-1/2 h-6 w-0.5 rounded-full bg-[var(--accent-focus)]"
                />
              )}
            </button>
          );
        })}

        <div className="pt-5 mt-5 border-t border-[var(--border-hairline)] space-y-2">
          <p className="text-xs font-medium text-[var(--text-muted)]">Data Lokal</p>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            <button
              type="button"
              onClick={handleExportClick}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Import</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="sr-only"
          />
          {backupNotice && (
            <p
              role="status"
              className={`text-[11px] leading-snug ${
                backupNotice.ok
                  ? 'text-[var(--accent-focus)]'
                  : 'text-[var(--accent-terracotta)]'
              }`}
            >
              {backupNotice.message}
            </p>
          )}
        </div>
      </nav>

      {/* Active Submenu Panel */}
      <div className="lg:col-span-9 lg:pl-10 space-y-8">
        {/* SUBMENU 1: PENGATURAN AI */}
        {activeSubTab === 'ai' && (
          <>
            {/* Penghitung Keluaran Token AI */}
            <section
              aria-labelledby="token-meter-heading"
              className="pb-7 border-b border-[var(--border-hairline)] space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="token-meter-heading"
                    className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                  >
                    Token AI
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onResetTokenUsage}
                  aria-label="Reset penghitung token"
                  title="Reset"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-5 lg:gap-y-0 lg:divide-x divide-[var(--border-hairline)]">
                <div className="pr-4 lg:pr-5">
                  <p className="text-xs text-[var(--text-muted)]">Output</p>
                  <p
                    data-testid="token-output"
                    className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-focus)]"
                  >
                    {tokenUsage.outputTokens.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="pl-4 lg:px-5">
                  <p className="text-xs text-[var(--text-muted)]">Input</p>
                  <p
                    data-testid="token-input"
                    className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]"
                  >
                    {tokenUsage.inputTokens.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="pr-4 lg:px-5">
                  <p className="text-xs text-[var(--text-muted)]">Total</p>
                  <p
                    data-testid="token-total"
                    className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]"
                  >
                    {tokenUsage.totalTokens.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="pl-4 lg:pl-5">
                  <p className="text-xs text-[var(--text-muted)]">Panggilan</p>
                  <p
                    data-testid="token-calls"
                    className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]"
                  >
                    {tokenUsage.aiCalls}
                  </p>
                </div>
              </div>
            </section>

            {/* Multi-Provider AI & Uji Koneksi */}
            <section aria-labelledby="ai-provider-heading" className="space-y-6">
              <div>
                <h2
                  id="ai-provider-heading"
                  className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Provider AI
                </h2>
              </div>

              {/* Provider Selector */}
              <div
                role="radiogroup"
                aria-label="Pilih penyedia AI"
                className="grid grid-cols-1 md:grid-cols-3 gap-5"
              >
                {(['gemini', 'openai', 'ollama'] as AIProviderId[]).map((id) => {
                  const item = AI_PROVIDER_MODELS[id];
                  const selected = settings.aiProvider === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => handleProviderChange(id)}
                      className={`text-left pt-3.5 pb-1 border-t-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                        selected
                          ? 'border-[var(--accent-focus)] text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] hover:border-[var(--text-muted)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </span>
                        {selected && (
                          <span className="text-xs font-medium text-[var(--accent-focus)]">
                            Dipilih
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">
                        {item.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Model Quick Pick + Custom Model ID */}
              <div className="pt-5 border-t border-[var(--border-hairline)] space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    Pilihan cepat model ({providerConfig.name})
                  </p>
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="custom-ai-model-input"
                      className="text-[11px] text-[var(--text-muted)]"
                    >
                      ID Model:
                    </label>
                    <input
                      id="custom-ai-model-input"
                      type="text"
                      value={settings.aiModel}
                      onChange={(e) => onUpdateSettings({ aiModel: e.target.value })}
                      className="w-44 border-b border-[var(--border-hairline)] bg-transparent px-1 py-0.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  {providerConfig.models.map((model) => {
                    const selected = settings.aiModel === model.id;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => onUpdateSettings({ aiModel: model.id })}
                        className={`text-left pt-2.5 pb-1 border-t-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                          selected
                            ? 'border-[var(--accent-focus)] text-[var(--text-primary)]'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {model.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{model.note}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[var(--border-hairline)] items-start">
                {settings.aiProvider === 'ollama' ? (
                  <div>
                    <label
                      htmlFor="ollama-endpoint-input"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      Endpoint Ollama Lokal (tauri-plugin-http, bebas CORS)
                    </label>
                    <input
                      id="ollama-endpoint-input"
                      type="url"
                      value={settings.ollamaEndpoint}
                      onChange={(e) => onUpdateSettings({ ollamaEndpoint: e.target.value })}
                      placeholder="http://localhost:11434"
                      className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="cloud-api-key-input"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      API Key {providerConfig.name} (Tauri Store Lokal)
                    </label>
                    <div className="flex items-center gap-2 border-b border-[var(--border-hairline)] focus-within:border-[var(--accent-focus)]">
                      <input
                        id="cloud-api-key-input"
                        type={showApiKey ? 'text' : 'password'}
                        value={settings.apiKey}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdateSettings({
                            apiKey: val,
                            ...(val.trim().length > 0 && settings.useLocalHeuristicFallback
                              ? { useLocalHeuristicFallback: false }
                              : {}),
                          });
                        }}
                        placeholder={`Masukkan API Key ${providerConfig.name} (opsional)`}
                        className="flex-1 min-w-0 bg-transparent px-0.5 py-2 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((prev) => !prev)}
                        aria-label={showApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        {showApiKey ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                      Disimpan lokal di perangkat lewat Tauri Store (terpisah dari SQLite) & dikirim via HTTP bebas CORS.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Mode Heuristik Kata Kunci Lokal
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Evaluasi lokal 0 token tanpa panggilan AI eksternal
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.useLocalHeuristicFallback}
                    aria-label="Aktifkan Mode Heuristik Kata Kunci Lokal"
                    onClick={() =>
                      onUpdateSettings({
                        useLocalHeuristicFallback: !settings.useLocalHeuristicFallback,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                      settings.useLocalHeuristicFallback
                        ? 'bg-[var(--accent-focus)]'
                        : 'bg-[var(--border-hairline)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                        settings.useLocalHeuristicFallback ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Layer 3 Visual Fallback Toggle */}
              <div className="pt-5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Layer 3 Visual Fallback di RAM
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                    Aktif hanya jika Layer 2 masih ragu (mis. judul &quot;YouTube&quot; / &quot;New Tab&quot;). Kompresi 1024px JPEG 100% di RAM + pHash 8×8 tanpa menulis ke disk.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.enableLayer3Visual}
                  aria-label="Layer 3 Visual Fallback di RAM"
                  onClick={() =>
                    onUpdateSettings({ enableLayer3Visual: !settings.enableLayer3Visual })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                    settings.enableLayer3Visual
                      ? 'bg-[var(--accent-focus)]'
                      : 'bg-[var(--border-hairline)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                      settings.enableLayer3Visual ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-5 border-t border-[var(--border-hairline)] flex flex-wrap items-start gap-4">
                <button
                  type="button"
                  onClick={() => void handleTestConnection()}
                  disabled={connTest.status === 'testing'}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent-focus-solid)] hover:bg-[var(--accent-focus-hover)] text-white text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)]"
                >
                  {connTest.status === 'testing' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>Uji Koneksi AI</span>
                </button>

                {connTest.status !== 'idle' && (
                  <div
                    role="status"
                    data-testid="connection-test-result"
                    className="flex-1 min-w-[240px] py-0.5 text-xs space-y-2"
                  >
                    <div>
                      <p
                        className={`font-semibold flex items-center gap-1.5 ${
                          connTest.status === 'error'
                            ? 'text-[var(--accent-terracotta)]'
                            : connTest.status === 'success'
                            ? 'text-[var(--accent-focus)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {connTest.status === 'error' ? (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        ) : connTest.status === 'success' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : null}
                        <span>{connTest.message}</span>
                      </p>
                      {connTest.detail && (
                        <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] break-words">
                          {connTest.detail}
                        </p>
                      )}
                    </div>

                    {connTest.availableModels && connTest.availableModels.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Model terdeteksi (klik untuk memilih):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {connTest.availableModels.map((modelName) => (
                            <button
                              key={modelName}
                              type="button"
                              onClick={() => onUpdateSettings({ aiModel: modelName })}
                              className="px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent-focus)] font-mono text-[11px] text-[var(--text-primary)] transition-colors"
                            >
                              {modelName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* SUBMENU 2: PENGATURAN POMODORO */}
        {activeSubTab === 'pomodoro' && (
          <section aria-labelledby="pomodoro-settings-heading" className="space-y-6">
            <div>
              <h2
                id="pomodoro-settings-heading"
                className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
              >
                Durasi Pomodoro
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
              <div>
                <label
                  htmlFor="input-pomo-focus"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Durasi Fase Fokus Kerja (menit)
                </label>
                <NumberInput
                  id="input-pomo-focus"
                  min={1}
                  max={120}
                  value={settings.pomodoroFocusMin}
                  onCommit={(next) => onUpdateSettings({ pomodoroFocusMin: next })}
                  className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-base font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Default: 25 menit</p>
              </div>

              <div>
                <label
                  htmlFor="input-pomo-short"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Durasi Istirahat Pendek (menit)
                </label>
                <NumberInput
                  id="input-pomo-short"
                  min={1}
                  max={30}
                  value={settings.pomodoroShortBreakMin}
                  onCommit={(next) => onUpdateSettings({ pomodoroShortBreakMin: next })}
                  className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-base font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Default: 5 menit</p>
              </div>

              <div>
                <label
                  htmlFor="input-pomo-long"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Durasi Istirahat Panjang (menit)
                </label>
                <NumberInput
                  id="input-pomo-long"
                  min={1}
                  max={60}
                  value={settings.pomodoroLongBreakMin}
                  onCommit={(next) => onUpdateSettings({ pomodoroLongBreakMin: next })}
                  className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-base font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Default: 15 menit</p>
              </div>

              <div>
                <label
                  htmlFor="input-pomo-cycles"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Siklus Sebelum Istirahat Panjang
                </label>
                <NumberInput
                  id="input-pomo-cycles"
                  min={1}
                  max={10}
                  value={settings.pomodoroCyclesBeforeLongBreak}
                  onCommit={(next) => onUpdateSettings({ pomodoroCyclesBeforeLongBreak: next })}
                  className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-base font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                />
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Default: setiap 4 siklus</p>
              </div>
            </div>

            <div className="pt-5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Suara Notifikasi
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Mulai, selesai, pindah sesi, dan 10 detik terakhir.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.enableSoundNotifications ?? true}
                aria-label="Aktifkan suara notifikasi"
                onClick={() =>
                  onUpdateSettings({
                    enableSoundNotifications: !(settings.enableSoundNotifications ?? true),
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                  settings.enableSoundNotifications ?? true
                    ? 'bg-[var(--accent-focus)]'
                    : 'bg-[var(--border-hairline)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                    settings.enableSoundNotifications ?? true ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="pt-5 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[var(--text-muted)]">
                Ringkasan ritme aktif:{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {settings.pomodoroFocusMin}m fokus
                </strong>{' '}
                ·{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {settings.pomodoroShortBreakMin}m istirahat pendek
                </strong>{' '}
                ·{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {settings.pomodoroLongBreakMin}m istirahat panjang tiap{' '}
                  {settings.pomodoroCyclesBeforeLongBreak} siklus
                </strong>
              </span>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Kembalikan Default</span>
              </button>
            </div>
          </section>
        )}

        {/* SUBMENU 3: PENGATURAN IZIN */}
        {activeSubTab === 'permissions' && (
          <>
            <section
              aria-labelledby="permissions-escalation-heading"
              className="pb-7 border-b border-[var(--border-hairline)] space-y-6"
            >
              <div>
                <h2
                  id="permissions-escalation-heading"
                  className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Izin & Eskalasi
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <div>
                  <label
                    htmlFor="input-grace-period"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Masa Toleransi Distraksi (detik, mulai 0)
                  </label>
                  <NumberInput
                    id="input-grace-period"
                    min={0}
                    max={600}
                    value={settings.gracePeriodSec}
                    onCommit={(next) => onUpdateSettings({ gracePeriodSec: next })}
                    className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-base font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                  />
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    Jeda aman sebelum pengingat Tahap 1 muncul (default 45 detik)
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="input-autoclose-delay"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Batas Waktu Auto-Close Aplikasi (detik, mulai 0)
                  </label>
                  <NumberInput
                    id="input-autoclose-delay"
                    min={0}
                    max={3600}
                    value={settings.autoCloseDelaySec}
                    onCommit={(next) => onUpdateSettings({ autoCloseDelaySec: next })}
                    className="w-full border-b border-[var(--border-hairline)] bg-transparent px-0.5 py-2 font-mono text-base font-medium tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                  />
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    Dihitung setelah Masa Toleransi terpenuhi (default 300 detik)
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
                {[
                  {
                    key: 'enableStage3Border' as const,
                    title: 'Penanda Bingkai Tahap 3 (Aksen Terakota)',
                    desc: 'Menampilkan bingkai aksen terakota halus di tepi layar saat durasi distraksi memasuki Tahap 3 (5+ menit).',
                    checked: settings.enableStage3Border,
                  },
                  {
                    key: 'enableStage3AutoClose' as const,
                    title: 'Izin Auto-Close Aplikasi Tahap 3',
                    desc: 'Mengizinkan Lensa Fokus menutup otomatis aplikasi pengganggu non-sistem setelah Masa Toleransi + Batas Waktu Auto-Close terpenuhi.',
                    checked: settings.enableStage3AutoClose,
                  },
                ].map((toggle) => (
                  <div
                    key={toggle.key}
                    className="py-4 first:pt-1 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {toggle.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                        {toggle.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={toggle.checked}
                      aria-label={toggle.title}
                      onClick={() =>
                        onUpdateSettings({
                          [toggle.key]: !toggle.checked,
                        } as Partial<AppSettings>)
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                        toggle.checked ? 'bg-[var(--accent-focus)]' : 'bg-[var(--border-hairline)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                          toggle.checked ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                ))}

                {/* Local Camera Gaze Detection */}
                <div className="py-4 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        Deteksi Tatapan (Kamera Lokal)
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                        100% lokal di RAM (1 FPS, 320×240). Deteksi menunduk/menoleh saat fase fokus (mati saat istirahat/jeda).
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.enableGazeDetection ?? false}
                      aria-label="Aktifkan Deteksi Tatapan Kamera Lokal"
                      onClick={() =>
                        onUpdateSettings({
                          enableGazeDetection: !(settings.enableGazeDetection ?? false),
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                        settings.enableGazeDetection ?? false
                          ? 'bg-[var(--accent-focus)]'
                          : 'bg-[var(--border-hairline)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                          settings.enableGazeDetection ?? false ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {(settings.enableGazeDetection ?? false) && (
                    <div className="flex items-center justify-between gap-4 pl-0 pt-1">
                      <label
                        htmlFor="input-gaze-tolerance"
                        className="text-xs text-[var(--text-secondary)]"
                      >
                        Toleransi di luar layar (detik)
                      </label>
                      <NumberInput
                        id="input-gaze-tolerance"
                        min={3}
                        max={120}
                        value={settings.gazeAwayToleranceSec ?? 15}
                        onCommit={(next) =>
                          onUpdateSettings({ gazeAwayToleranceSec: next })
                        }
                        className="w-20 border-b border-[var(--border-hairline)] bg-transparent px-1 py-1 text-right font-mono text-sm tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-focus)]"
                      />
                    </div>
                  )}
                </div>

                {/* Browser Auto-Close Target Mode */}
                <div className="py-4 last:pb-0 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Mode Tutup Browser
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                      Tab saja (Ctrl+W) atau satu jendela browser terkait.
                    </p>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Mode tutup browser"
                    className="inline-flex rounded-[4px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 shrink-0"
                  >
                    {(
                      [
                        { id: 'tab', label: 'Tab saja' },
                        { id: 'window', label: 'Jendela saja' },
                      ] as const
                    ).map((opt) => {
                      const active = (settings.browserCloseMode ?? 'tab') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onUpdateSettings({ browserCloseMode: opt.id })}
                          className={`px-3 py-1.5 rounded-[3px] font-pixel text-[11px] font-semibold tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-focus)] ${
                            active
                              ? 'bg-[var(--accent-focus-solid)] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Izin Sementara 15 Menit Aktif + Proteksi Proses Sistem */}
            <section aria-labelledby="temp-allows-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3
                    id="temp-allows-heading"
                    className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]"
                  >
                    Izin Jendela Sementara (15 Menit)
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Jendela yang Anda izinkan sementara dari Monitor Jendela Aktif atau Floating Overlay Tahap 2
                  </p>
                </div>
                {activeAllows.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAllTempAllows}
                    className="text-xs font-medium text-[var(--accent-terracotta)] hover:underline whitespace-nowrap"
                  >
                    Cabut Semua Izin
                  </button>
                )}
              </div>

              {activeAllows.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-2">
                  Belum ada jendela dengan izin sementara 15 menit yang aktif saat ini.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {activeAllows.map((entry) => {
                    const remainingMin = Math.max(
                      1,
                      Math.ceil((entry.expiresAtMs - Date.now()) / 60000)
                    );
                    return (
                      <li
                        key={entry.key}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {entry.appName}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] truncate">
                            {entry.windowTitle} · sisa {remainingMin} menit
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRevokeTempAllow(entry.key)}
                          aria-label={`Cabut izin sementara untuk '${entry.appName}'`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)]/10 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="pt-4 border-t border-[var(--border-hairline)]">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Proteksi Proses Sistem Windows (Tidak Pernah Ditutup)
                </p>
                <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {Array.from(PROTECTED_WINDOWS_PROCESSES).join(' · ')}
                </p>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
