import { FormEvent, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import { FocusLensIcon } from "../components/FocusLensIcon";
import { useSessionStore } from "../store/sessionStore";
import { isTauriRuntime } from "../services/tauriBridge";
import {
  testAiConnection,
  type AiConnectionTestResult,
} from "../services/aiClient";
import type { AiProvider, FocusStatus, RuleType } from "../types";

type ActiveTab = "desk" | "rules" | "report" | "settings";

function formatDurationHuman(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds} dtk`;
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins}m ${secs}d`;
}

function formatTimerClock(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function statusLabelText(status: FocusStatus): string {
  switch (status) {
    case "focused":
      return "Selaras dengan Target";
    case "distracted":
      return "Di Luar Target";
    case "privacy_paused":
      return "Jeda Privasi Otomatis";
    case "ambiguous":
      return "Konteks Abu-Abu";
    default:
      return "Siaga (Belum Mulai)";
  }
}

function statusBadgeStyle(status: FocusStatus): string {
  if (status === "focused") {
    return "bg-focus-bg text-focus-ink border-focus-border";
  }
  if (status === "distracted" || status === "ambiguous") {
    return "bg-drift-bg text-drift-ink border-drift-border";
  }
  return "bg-subtle text-ink border-line";
}

const SIMULATION_SAMPLES = [
  {
    label: "VS Code (Layer 1 Whitelist)",
    appName: "Code.exe",
    windowTitle: "tracker.rs - focus-assistant - Visual Studio Code",
  },
  {
    label: "Browser: Dokumentasi Tauri (Layer 2 Fokus)",
    appName: "msedge.exe",
    windowTitle: "Window Customization | Tauri v2 Documentation",
  },
  {
    label: "YouTube Shorts (Layer 2 Distraksi)",
    appName: "chrome.exe",
    windowTitle: "Funny Cat Compilation #shorts - YouTube",
  },
  {
    label: "Bitwarden Vault (Layer 1 Jeda Privasi)",
    appName: "Bitwarden.exe",
    windowTitle: "Bitwarden Password Manager - Unlocked",
  },
  {
    label: "Steam Client (Layer 1 Blacklist)",
    appName: "steam.exe",
    windowTitle: "Steam Store - Featured & Recommended",
  },
];

export function Dashboard() {
  const {
    isLoadingData,
    errorMessage,
    clearError,
    theme,
    toggleTheme,
    activeSession,
    pastSessions,
    activityLogs,
    rules,
    settings,
    currentWindow,
    currentStatus,
    currentReason,
    assistantReply,
    lastLayerUsed,
    continuousDistractedSeconds,
    escalationStage,
    isEvaluatingAi,
    sessionTokenUsage,
    startSession,
    stopSession,
    ingestWindowSample,
    addRule,
    removeRule,
    whitelistCurrentWindow15Min,
    acknowledgeReturnToWork,
    updateSettings,
    fastForwardDistractionForTest,
  } = useSessionStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>("desk");
  const [goalInput, setGoalInput] = useState("");
  const [goalError, setGoalError] = useState<string | null>(null);

  const [rulePattern, setRulePattern] = useState("");
  const [ruleType, setRuleType] = useState<RuleType>("whitelist");
  const [ruleFeedback, setRuleFeedback] = useState<string | null>(null);

  const [draftSettings, setDraftSettings] = useState(settings);
  const [showApiKey, setShowApiKey] = useState(false);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState<string | null>(
    null
  );
  const [isTestingAi, setIsTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] =
    useState<AiConnectionTestResult | null>(null);

  // Keep draft settings aligned when store finishes hydrating
  const [syncedSettingsRef, setSyncedSettingsRef] = useState(settings);
  if (settings !== syncedSettingsRef) {
    setSyncedSettingsRef(settings);
    setDraftSettings(settings);
  }

  const handleStartSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim()) {
      setGoalError(
        "Tuliskan target sesi kerja terlebih dahulu agar asisten dapat menilai konteks layar."
      );
      return;
    }
    setGoalError(null);
    await startSession(goalInput);
  };

  const handleAddRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rulePattern.trim()) {
      setRuleFeedback("Masukkan nama aplikasi atau kata kunci judul jendela.");
      return;
    }
    await addRule(rulePattern, ruleType);
    setRulePattern("");
    setRuleFeedback("Aturan baru berhasil disimpan ke database lokal.");
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    await updateSettings(draftSettings);
    setSettingsSavedNotice("Pengaturan AI dan toleransi berhasil disimpan.");
  };

  const handleTestAiConnection = async () => {
    setIsTestingAi(true);
    setAiTestResult(null);
    setSettingsSavedNotice(null);
    try {
      const result = await testAiConnection(draftSettings);
      setAiTestResult(result);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menguji koneksi AI.";
      setAiTestResult({ ok: false, message: msg });
    } finally {
      setIsTestingAi(false);
    }
  };

  const dailySummary = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    const todaySessions = pastSessions.filter((s) => s.startedAt >= todayMs);
    const allToday = activeSession
      ? [activeSession, ...todaySessions]
      : todaySessions;

    const totalFocus = allToday.reduce((acc, s) => acc + s.focusSeconds, 0);
    const totalDistracted = allToday.reduce(
      (acc, s) => acc + s.distractedSeconds,
      0
    );
    const totalPaused = allToday.reduce((acc, s) => acc + s.pausedSeconds, 0);
    const trackedTotal = totalFocus + totalDistracted;
    const focusScore =
      trackedTotal > 0 ? Math.round((totalFocus / trackedTotal) * 100) : null;

    const distractorMap = new Map<string, number>();
    for (const log of activityLogs) {
      if (log.timestamp >= todayMs && log.status === "distracted") {
        const prev = distractorMap.get(log.appName) ?? 0;
        distractorMap.set(log.appName, prev + Math.max(log.durationSeconds, 2));
      }
    }
    const topDistractors = Array.from(distractorMap.entries())
      .map(([appName, seconds]) => ({ appName, seconds }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 5);

    return {
      sessionCount: allToday.length,
      totalFocus,
      totalDistracted,
      totalPaused,
      focusScore,
      topDistractors,
    };
  }, [pastSessions, activeSession, activityLogs]);

  const graceProgressPct = Math.min(
    100,
    Math.round(
      (continuousDistractedSeconds / Math.max(settings.gracePeriodSeconds, 1)) *
        100
    )
  );

  const inTauri = isTauriRuntime();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-canvas text-ink flex flex-col">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FocusLensIcon
                  status={activeSession ? currentStatus : "idle"}
                  stage={escalationStage}
                  size={34}
                />
                <div>
                  <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-ink block leading-none">
                    Lensa Fokus
                  </span>
                  <span className="text-xs text-ink-muted block mt-1">
                    Pendamping kerja kontekstual hemat memori
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {!inTauri && (
                  <a
                    href="/?window=overlay"
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] inline-flex items-center rounded-control border border-line bg-canvas px-3 py-2 text-xs sm:text-sm font-medium text-ink hover:bg-subtle transition-colors"
                  >
                    Buka Jendela Overlay
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void toggleTheme()}
                  aria-label={
                    theme === "light"
                      ? "Ganti ke tema gelap"
                      : "Ganti ke tema terang"
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-control border border-line bg-canvas px-3.5 py-2 text-xs sm:text-sm font-medium text-ink hover:bg-subtle active:translate-y-[1px] transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-full border border-ink"
                    style={{
                      backgroundColor:
                        theme === "light" ? "#1C1A17" : "#F3EFE6",
                    }}
                  />
                  <span>{theme === "light" ? "Tema Gelap" : "Tema Terang"}</span>
                </button>
              </div>
            </div>

            <nav
              aria-label="Navigasi utama"
              className="mt-3 flex flex-wrap gap-2"
            >
              {(
                [
                  { id: "desk", label: "Meja Fokus" },
                  { id: "rules", label: "Aturan & Privasi" },
                  { id: "report", label: "Ringkasan Harian" },
                  { id: "settings", label: "Pengaturan AI" },
                ] as const
              ).map((tab) => {
                const isCurrent = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[44px] rounded-control px-3.5 py-2 text-sm transition-colors ${
                      isCurrent
                        ? "bg-ink text-canvas font-semibold border border-ink"
                        : "bg-canvas text-ink font-medium border border-line hover:bg-subtle"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8"
        >
          {isLoadingData && (
            <div
              role="status"
              className="mb-5 rounded-panel border border-line bg-surface p-4 text-sm text-ink"
            >
              Memuat catatan sesi, aturan privasi, dan pengaturan lokal...
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-panel border-2 border-drift-border bg-drift-bg p-4 text-sm text-drift-ink flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Gangguan Pemrosesan Konteks</p>
                <p className="mt-0.5 break-words">
                  {errorMessage} Periksa konfigurasi di tab Pengaturan AI atau lanjutkan memakai penyaringan lokal Layer 1.
                </p>
              </div>
              <button
                type="button"
                onClick={clearError}
                className="min-h-[44px] rounded-control border border-drift-border bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Tutup Pesan
              </button>
            </div>
          )}

          {activeTab === "desk" && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink">
                  Meja Fokus Kontekstual
                </h1>
                <p className="mt-1 text-sm sm:text-base text-ink-muted max-w-2xl">
                  Tetapkan satu target kerja spesifik. Jendela aktif disaring melalui aturan lokal gratis sebelum memerlukan evaluasi AI atau tangkapan layar di RAM.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
                <section
                  aria-labelledby="session-control-heading"
                  className="rounded-panel border border-line bg-surface p-4 sm:p-6 space-y-5"
                >
                  {!activeSession ? (
                    <form onSubmit={(e) => void handleStartSession(e)} noValidate>
                      <h2
                        id="session-control-heading"
                        className="font-serif text-lg sm:text-xl font-bold text-ink"
                      >
                        Deklarasi Target Sesi
                      </h2>
                      <p className="mt-1 text-sm text-ink-muted">
                        Tulis apa yang ingin kamu selesaikan pada sesi ini agar tab browser dan referensi kerja tidak salah dianggap distraksi.
                      </p>

                      <div className="mt-4">
                        <label
                          htmlFor="session-goal-input"
                          className="block text-sm font-semibold text-ink mb-1.5"
                        >
                          Target Sesi Kerja
                        </label>
                        <textarea
                          id="session-goal-input"
                          rows={3}
                          value={goalInput}
                          onChange={(e) => {
                            setGoalInput(e.target.value);
                            if (goalError) setGoalError(null);
                          }}
                          placeholder="Contoh: Mengerjakan endpoint autentikasi Rust dan migrasi tabel SQLite"
                          className="w-full rounded-control border border-line bg-canvas px-3.5 py-2.5 text-sm sm:text-base text-ink placeholder:text-ink-muted focus:border-accent"
                        />
                        {goalError && (
                          <p
                            role="alert"
                            className="mt-1.5 text-xs font-semibold text-drift-ink"
                          >
                            {goalError}
                          </p>
                        )}
                      </div>

                      {pastSessions.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs font-medium text-ink-muted mb-1.5">
                            Gunakan kembali target sesi sebelumnya:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {Array.from(
                              new Set(pastSessions.map((s) => s.goalText))
                            )
                              .slice(0, 3)
                              .map((goal) => (
                                <button
                                  key={goal}
                                  type="button"
                                  onClick={() => setGoalInput(goal)}
                                  className="min-h-[44px] rounded-control border border-line bg-canvas px-3 py-1.5 text-xs text-ink hover:bg-subtle text-left max-w-full truncate"
                                >
                                  {goal}
                                </button>
                              ))}
                          </div>
                        </div>
                      )}

                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button
                          type="submit"
                          className="min-h-[44px] rounded-control bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover active:translate-y-[1px] transition-colors"
                        >
                          Mulai Sesi Fokus
                        </button>
                        <span className="text-xs text-ink-muted">
                          Toleransi distraksi aktif: {settings.gracePeriodSeconds} detik
                        </span>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                        <div className="min-w-0 flex-1">
                          <span className="inline-block text-xs font-semibold uppercase tracking-normal text-ink-muted">
                            Target Sesi Aktif
                          </span>
                          <h2
                            id="session-control-heading"
                            className="font-serif text-xl font-bold text-ink mt-0.5 break-words"
                          >
                            {activeSession.goalText}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => void stopSession()}
                          className="min-h-[44px] rounded-control border border-line bg-canvas px-4 py-2 text-sm font-semibold text-ink hover:bg-subtle active:translate-y-[1px] transition-colors"
                        >
                          Akhiri & Simpan Sesi
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-control border border-line bg-canvas p-3">
                          <span className="text-xs text-ink-muted block">
                            Durasi Fokus
                          </span>
                          <span className="mt-1 block font-mono text-xl font-bold text-focus-ink tabular-nums">
                            {formatTimerClock(activeSession.focusSeconds)}
                          </span>
                        </div>
                        <div className="rounded-control border border-line bg-canvas p-3">
                          <span className="text-xs text-ink-muted block">
                            Waktu Terdistraksi
                          </span>
                          <span className="mt-1 block font-mono text-xl font-bold text-drift-ink tabular-nums">
                            {formatTimerClock(activeSession.distractedSeconds)}
                          </span>
                        </div>
                        <div className="rounded-control border border-line bg-canvas p-3">
                          <span className="text-xs text-ink-muted block">
                            Jeda Privasi
                          </span>
                          <span className="mt-1 block font-mono text-xl font-bold text-ink tabular-nums">
                            {formatTimerClock(activeSession.pausedSeconds)}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-panel border border-line bg-canvas p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <FocusLensIcon
                              status={currentStatus}
                              stage={escalationStage}
                              size={28}
                            />
                            <span
                              className={`inline-block rounded-control border px-2.5 py-1 text-xs font-semibold ${statusBadgeStyle(
                                currentStatus
                              )}`}
                            >
                              {statusLabelText(currentStatus)}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-ink-muted">
                            {isEvaluatingAi
                              ? "Mengevaluasi konteks..."
                              : `Keputusan Layer ${lastLayerUsed}`}
                          </span>
                        </div>

                        {currentWindow ? (
                          <div className="text-sm">
                            <p className="font-mono text-xs text-ink-muted">
                              Aplikasi: {currentWindow.appName}
                            </p>
                            <p className="font-semibold text-ink break-words mt-0.5">
                              {currentWindow.windowTitle}
                            </p>
                          </div>
                        ) : (
                          <p className="text-sm text-ink-muted">
                            Menunggu sensor membaca perpindahan jendela aktif...
                          </p>
                        )}

                        <p className="text-xs text-ink-muted leading-relaxed">
                          Alasan: {currentReason}
                        </p>

                        <div className="rounded-control border border-line bg-surface px-3 py-2 text-xs font-mono text-ink-muted flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Keluaran Token AI (Sesi Ini):{" "}
                            <strong className="text-ink tabular-nums">
                              {sessionTokenUsage.completionTokens}
                            </strong>{" "}
                            token
                          </span>
                          <span className="tabular-nums">
                            Input: {sessionTokenUsage.promptTokens} | Total:{" "}
                            {sessionTokenUsage.totalTokens} ({sessionTokenUsage.requestCount}x panggilan AI)
                          </span>
                        </div>

                        {currentStatus === "distracted" && (
                          <div className="pt-2 border-t border-line space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-drift-ink">
                                {escalationStage === 0
                                  ? `Masa Toleransi (${continuousDistractedSeconds}d / ${settings.gracePeriodSeconds}d)`
                                  : `Eskalasi Tahap ${escalationStage} Aktif (${formatTimerClock(
                                      continuousDistractedSeconds
                                    )})`}
                              </span>
                              <span className="font-mono text-ink-muted">
                                {graceProgressPct}%
                              </span>
                            </div>
                            <div
                              role="progressbar"
                              aria-label="Progres masa toleransi distraksi"
                              aria-valuenow={graceProgressPct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              className="h-2 w-full rounded-full bg-subtle overflow-hidden border border-line"
                            >
                              <div
                                className="h-full bg-accent transition-all"
                                style={{ width: `${graceProgressPct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="pt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void whitelistCurrentWindow15Min()}
                            className="min-h-[44px] rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                          >
                            Izinkan Jendela Ini 15 Menit
                          </button>
                          {escalationStage > 0 && (
                            <button
                              type="button"
                              onClick={() => void acknowledgeReturnToWork()}
                              className="min-h-[44px] rounded-control bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover transition-colors"
                            >
                              Reset Eskalasi ({assistantReply.slice(0, 28)}...)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <details className="rounded-panel border border-line bg-canvas p-3.5">
                    <summary className="min-h-[44px] flex items-center justify-between text-sm font-semibold text-ink">
                      <span>
                        Panel Uji Simulasi Sensor & Eskalasi{" "}
                        {!inTauri ? "(Mode Pratinjau Browser)" : "(Alat Uji)"}
                      </span>
                      <span className="text-xs font-normal text-ink-muted">
                        Klik untuk buka/tutup
                      </span>
                    </summary>
                    <div className="mt-3 pt-3 border-t border-line space-y-3 text-xs">
                      <p className="text-ink-muted">
                        Gunakan tombol di bawah ini untuk menyimulasikan perpindahan jendela OS dan menguji respons 3-Layer Funnel beserta perubahan Floating Overlay.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {SIMULATION_SAMPLES.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() =>
                              void ingestWindowSample({
                                appName: item.appName,
                                windowTitle: item.windowTitle,
                                processId: 4242,
                                timestampMs: Date.now(),
                              })
                            }
                            className="min-h-[44px] rounded-control border border-line bg-surface px-3 py-2 text-left text-xs font-medium text-ink hover:bg-subtle transition-colors"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-line">
                        <p className="font-semibold text-ink mb-2">
                          Uji Cepat Tahap Eskalasi Overlay (saat sesi berjalan):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!activeSession}
                            onClick={() => fastForwardDistractionForTest(75)}
                            className="min-h-[44px] rounded-control border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                          >
                            Uji Tahap 1 (1m 15d)
                          </button>
                          <button
                            type="button"
                            disabled={!activeSession}
                            onClick={() => fastForwardDistractionForTest(195)}
                            className="min-h-[44px] rounded-control border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                          >
                            Uji Tahap 2 Kartu Tombol (3m 15d)
                          </button>
                          <button
                            type="button"
                            disabled={!activeSession}
                            onClick={() => fastForwardDistractionForTest(310)}
                            className="min-h-[44px] rounded-control border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
                          >
                            Uji Tahap 3 (5m 10d)
                          </button>
                        </div>
                      </div>
                    </div>
                  </details>
                </section>

                <section
                  aria-labelledby="activity-stream-heading"
                  className="rounded-panel border border-line bg-surface p-4 sm:p-6 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
                    <h2
                      id="activity-stream-heading"
                      className="font-serif text-lg font-bold text-ink"
                    >
                      Aliran Jendela Teragregasi
                    </h2>
                    <span className="text-xs text-ink-muted">
                      {activityLogs.length} catatan
                    </span>
                  </div>

                  {activityLogs.length === 0 ? (
                    <div className="py-10 text-center my-auto space-y-2">
                      <p className="text-sm font-semibold text-ink">
                        Belum ada aktivitas jendela yang tercatat
                      </p>
                      <p className="text-xs text-ink-muted max-w-xs mx-auto leading-relaxed">
                        Mulai sesi fokus di sebelah kiri. Setiap perpindahan aplikasi akan diagregasi durasinya tanpa memenuhi database.
                      </p>
                    </div>
                  ) : (
                    <ul className="mt-3 divide-y divide-line max-h-[520px] overflow-y-auto pr-1">
                      {activityLogs.slice(0, 18).map((log) => (
                        <li key={log.id} className="py-3 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-block rounded-control border px-2 py-0.5 text-xs font-semibold ${statusBadgeStyle(
                                log.status
                              )}`}
                            >
                              {statusLabelText(log.status)} (L{log.layerUsed})
                            </span>
                            <span className="font-mono text-xs text-ink-muted tabular-nums">
                              {formatDurationHuman(log.durationSeconds)}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-ink break-words">
                            {log.windowTitle || log.appName}
                          </p>
                          <p className="text-xs font-mono text-ink-muted">
                            {log.appName}
                          </p>
                          <p className="text-xs text-ink-muted">{log.reason}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeTab === "rules" && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink">
                  Aturan Lokal & Filter Privasi (Layer 1)
                </h1>
                <p className="mt-1 text-sm sm:text-base text-ink-muted max-w-2xl">
                  Semua pola di bawah ini diproses dalam 0 milidetik langsung di perangkat. Kata kunci privasi otomatis menjeda pengiriman teks maupun tangkapan layar ke AI.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleAddRule(e)}
                className="rounded-panel border border-line bg-surface p-4 sm:p-6 space-y-4"
              >
                <h2 className="font-serif text-lg font-bold text-ink">
                  Tambah Aturan Penyaringan
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.5fr_1fr_auto] md:items-end">
                  <div>
                    <label
                      htmlFor="rule-pattern-input"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Kata Kunci Aplikasi atau Judul Jendela
                    </label>
                    <input
                      id="rule-pattern-input"
                      type="text"
                      value={rulePattern}
                      onChange={(e) => setRulePattern(e.target.value)}
                      placeholder="Contoh: Obsidian, DBeaver, KlikBCA"
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="rule-type-select"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Kategori Aturan
                    </label>
                    <select
                      id="rule-type-select"
                      value={ruleType}
                      onChange={(e) => setRuleType(e.target.value as RuleType)}
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink"
                    >
                      <option value="whitelist">
                        Whitelist Kerja (Langsung Fokus)
                      </option>
                      <option value="blacklist">
                        Blacklist Hiburan (Langsung Distraksi)
                      </option>
                      <option value="privacy_ignore">
                        Abaikan Privasi (Auto-Pause Sensor)
                      </option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-control bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover transition-colors"
                  >
                    Simpan Aturan
                  </button>
                </div>
                {ruleFeedback && (
                  <p role="status" className="text-xs font-medium text-focus-ink">
                    {ruleFeedback}
                  </p>
                )}
              </form>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    {
                      type: "whitelist",
                      title: "Whitelist Kerja",
                      desc: "Aplikasi kerja mutlak yang langsung ditandai fokus.",
                    },
                    {
                      type: "blacklist",
                      title: "Blacklist Distraksi",
                      desc: "Aplikasi hiburan yang langsung memulai hitung toleransi.",
                    },
                    {
                      type: "privacy_ignore",
                      title: "Filter Privasi Sensitif",
                      desc: "Menjeda sensor otomatis dan memblokir panggilan AI.",
                    },
                  ] as const
                ).map((group) => {
                  const items = rules.filter((r) => r.ruleType === group.type);
                  return (
                    <section
                      key={group.type}
                      className="rounded-panel border border-line bg-surface p-4 sm:p-5 flex flex-col"
                    >
                      <h2 className="font-serif text-lg font-bold text-ink">
                        {group.title}
                      </h2>
                      <p className="text-xs text-ink-muted mt-1">{group.desc}</p>

                      {items.length === 0 ? (
                        <p className="mt-4 text-xs text-ink-muted italic">
                          Belum ada pola pada kategori ini. Tambahkan melalui formulir di atas.
                        </p>
                      ) : (
                        <ul className="mt-4 divide-y divide-line">
                          {items.map((rule) => (
                            <li
                              key={rule.id}
                              className="py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-mono text-sm text-ink break-all">
                                  {rule.pattern}
                                </span>
                                {rule.isTemporary && (
                                  <span className="ml-2 text-xs text-focus-ink font-medium">
                                    (15m sementara)
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                aria-label={`Hapus aturan ${rule.pattern}`}
                                onClick={() => void removeRule(rule.id)}
                                className="min-h-[44px] min-w-[44px] rounded-control border border-line bg-canvas px-2.5 text-xs font-medium text-ink hover:bg-subtle"
                              >
                                Hapus
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "report" && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink">
                  Ringkasan Fokus Harian
                </h1>
                <p className="mt-1 text-sm sm:text-base text-ink-muted max-w-2xl">
                  Seluruh angka dihitung murni dari sesi lokal di perangkatmu tanpa metrik tambahan.
                </p>
              </div>

              {dailySummary.sessionCount === 0 ? (
                <section className="rounded-panel border border-line bg-surface p-6 sm:p-8 space-y-3">
                  <h2 className="font-serif text-xl font-bold text-ink">
                    Belum Ada Sesi Fokus Hari Ini
                  </h2>
                  <p className="text-sm text-ink-muted max-w-xl">
                    Skor fokus harian dan daftar aplikasi pengganggu akan muncul secara nyata setelah kamu memulai minimal satu sesi kerja.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("desk")}
                    className="min-h-[44px] rounded-control bg-accent px-4 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
                  >
                    Ke Meja Fokus untuk Memulai
                  </button>
                </section>
              ) : (
                <>
                  <section
                    aria-label="Metrik sesi hari ini"
                    className="rounded-panel border border-line bg-surface p-4 sm:p-6 grid grid-cols-1 gap-4 sm:grid-cols-3"
                  >
                    <div>
                      <span className="text-xs text-ink-muted block">
                        Skor Fokus Hari Ini
                      </span>
                      <span className="mt-1 block font-serif text-3xl font-bold text-ink tabular-nums">
                        {dailySummary.focusScore !== null
                          ? `${dailySummary.focusScore}%`
                          : "Belum terukur"}
                      </span>
                      <span className="text-xs text-ink-muted">
                        Dari {dailySummary.sessionCount} sesi tercatat hari ini
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-ink-muted block">
                        Total Waktu Fokus
                      </span>
                      <span className="mt-1 block font-mono text-2xl font-bold text-focus-ink tabular-nums">
                        {formatDurationHuman(dailySummary.totalFocus)}
                      </span>
                      <span className="text-xs text-ink-muted">
                        Jeda privasi: {formatDurationHuman(dailySummary.totalPaused)}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs text-ink-muted block">
                        Total Waktu Terdistraksi
                      </span>
                      <span className="mt-1 block font-mono text-2xl font-bold text-drift-ink tabular-nums">
                        {formatDurationHuman(dailySummary.totalDistracted)}
                      </span>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <section className="rounded-panel border border-line bg-surface p-4 sm:p-6">
                      <h2 className="font-serif text-lg font-bold text-ink">
                        Aplikasi Pengganggu Terbanyak Hari Ini
                      </h2>
                      {dailySummary.topDistractors.length === 0 ? (
                        <p className="mt-3 text-sm text-ink-muted">
                          Belum ada aplikasi pengganggu yang tercatat pada sesi hari ini.
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-line">
                          {dailySummary.topDistractors.map((d) => (
                            <li
                              key={d.appName}
                              className="py-2.5 flex items-center justify-between gap-3"
                            >
                              <span className="font-mono text-sm text-ink break-all">
                                {d.appName}
                              </span>
                              <span className="font-mono text-xs text-drift-ink font-semibold tabular-nums">
                                {formatDurationHuman(d.seconds)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="rounded-panel border border-line bg-surface p-4 sm:p-6">
                      <h2 className="font-serif text-lg font-bold text-ink">
                        Riwayat Sesi Tersimpan
                      </h2>
                      {pastSessions.length === 0 ? (
                        <p className="mt-3 text-sm text-ink-muted">
                          Sesi aktif saat ini sedang berjalan. Riwayat lengkap muncul setelah sesi diakhiri dan disimpan.
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-line max-h-80 overflow-y-auto">
                          {pastSessions.map((ses) => (
                            <li key={ses.id} className="py-3 space-y-1">
                              <p className="text-sm font-semibold text-ink break-words">
                                {ses.goalText}
                              </p>
                              <div className="flex flex-wrap gap-3 text-xs font-mono text-ink-muted">
                                <span>
                                  Fokus: {formatDurationHuman(ses.focusSeconds)}
                                </span>
                                <span>
                                  Distraksi:{" "}
                                  {formatDurationHuman(ses.distractedSeconds)}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-6 max-w-3xl">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ink">
                  Pengaturan AI & Eskalasi
                </h1>
                <p className="mt-1 text-sm sm:text-base text-ink-muted">
                  Kunci API disimpan secara lokal lewat Tauri Store (bukan SQLite) dan dipanggil lewat jalur HTTP bebas CORS. Tanpa API Key, aplikasi tetap bekerja memakai Layer 1 dan heuristik kata kunci lokal.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSaveSettings(e)}
                className="rounded-panel border border-line bg-surface p-4 sm:p-6 space-y-5"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ai-provider-select"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Penyedia AI Kontekstual
                    </label>
                    <select
                      id="ai-provider-select"
                      value={draftSettings.provider}
                      onChange={(e) => {
                        const provider = e.target.value as AiProvider;
                        const defaultModel =
                          provider === "gemini"
                            ? "gemini-2.5-flash"
                            : provider === "openai"
                            ? "gpt-4o-mini"
                            : "llama3.2";
                        setDraftSettings({
                          ...draftSettings,
                          provider,
                          model: defaultModel,
                        });
                      }}
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm text-ink"
                    >
                      <option value="gemini">Google Gemini (Flash / Flash-Lite)</option>
                      <option value="openai">OpenAI (GPT-4o-mini)</option>
                      <option value="ollama">Ollama Lokal (100% Offline)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="ai-model-input"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Nama Model
                    </label>
                    <input
                      id="ai-model-input"
                      type="text"
                      value={draftSettings.model}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          model: e.target.value,
                        })
                      }
                      placeholder="gemini-2.5-flash"
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm font-mono text-ink"
                    />
                  </div>
                </div>

                {draftSettings.provider === "ollama" ? (
                  <div>
                    <label
                      htmlFor="ollama-url-input"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Endpoint Ollama Lokal
                    </label>
                    <input
                      id="ollama-url-input"
                      type="url"
                      value={draftSettings.ollamaBaseUrl}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          ollamaBaseUrl: e.target.value,
                        })
                      }
                      placeholder="http://localhost:11434"
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm font-mono text-ink"
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="ai-apikey-input"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      API Key ({draftSettings.provider.toUpperCase()})
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap gap-2">
                      <input
                        id="ai-apikey-input"
                        type={showApiKey ? "text" : "password"}
                        value={draftSettings.apiKey}
                        onChange={(e) =>
                          setDraftSettings({
                            ...draftSettings,
                            apiKey: e.target.value,
                          })
                        }
                        placeholder="Masukkan kunci API resmi milikmu"
                        className="min-h-[44px] flex-1 rounded-control border border-line bg-canvas px-3.5 py-2 text-sm font-mono text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="min-h-[44px] rounded-control border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
                      >
                        {showApiKey ? "Sembunyikan" : "Tampilkan"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="grace-period-input"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Masa Toleransi Distraksi (detik)
                    </label>
                    <input
                      id="grace-period-input"
                      type="number"
                      min={0}
                      max={3600}
                      value={draftSettings.gracePeriodSeconds}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftSettings({
                          ...draftSettings,
                          gracePeriodSeconds: Number.isNaN(val)
                            ? 0
                            : Math.max(0, Math.min(3600, val)),
                        });
                      }}
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm font-mono text-ink"
                    />
                    <span className="mt-1 block text-xs text-ink-muted">
                      Batas aman sebelum pengingat Tahap 1 muncul (default 45 detik).
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="autoclose-seconds-input"
                      className="block text-sm font-semibold text-ink mb-1.5"
                    >
                      Batas Waktu Auto-Close Aplikasi (detik)
                    </label>
                    <input
                      id="autoclose-seconds-input"
                      type="number"
                      min={0}
                      max={3600}
                      disabled={!draftSettings.enableAutoCloseStage3}
                      value={draftSettings.autoCloseAfterSeconds}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraftSettings({
                          ...draftSettings,
                          autoCloseAfterSeconds: Number.isNaN(val)
                            ? 0
                            : Math.max(0, Math.min(3600, val)),
                        });
                      }}
                      className="min-h-[44px] w-full rounded-control border border-line bg-canvas px-3.5 py-2 text-sm font-mono text-ink"
                    />
                    <span className="mt-1 block text-xs text-ink-muted">
                      Dihitung setelah Masa Toleransi habis (total:{" "}
                      {draftSettings.gracePeriodSeconds +
                        draftSettings.autoCloseAfterSeconds}{" "}
                      detik).
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-line">
                  <label
                    htmlFor="layer3-checkbox"
                    className="min-h-[44px] flex items-center gap-3 text-sm text-ink"
                  >
                    <input
                      id="layer3-checkbox"
                      type="checkbox"
                      checked={draftSettings.enableVisualLayer3}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          enableVisualLayer3: e.target.checked,
                        })
                      }
                      className="h-5 w-5 rounded border-line accent-accent"
                    />
                    <span>
                      Aktifkan Layer 3 Visual Fallback (kompresi JPEG 1024px 100% di RAM hanya saat judul jendela meragukan)
                    </span>
                  </label>

                  <label
                    htmlFor="stage3-checkbox"
                    className="min-h-[44px] flex items-center gap-3 text-sm text-ink"
                  >
                    <input
                      id="stage3-checkbox"
                      type="checkbox"
                      checked={draftSettings.enableStage3Dimming}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          enableStage3Dimming: e.target.checked,
                        })
                      }
                      className="h-5 w-5 rounded border-line accent-accent"
                    />
                    <span>
                      Aktifkan penanda bingkai terakota Tahap 3 saat distraksi melebihi 5 menit
                    </span>
                  </label>

                  <label
                    htmlFor="autoclose-checkbox"
                    className="min-h-[44px] flex items-center gap-3 text-sm text-ink"
                  >
                    <input
                      id="autoclose-checkbox"
                      type="checkbox"
                      checked={draftSettings.enableAutoCloseStage3}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          enableAutoCloseStage3: e.target.checked,
                        })
                      }
                      className="h-5 w-5 rounded border-line accent-accent"
                    />
                    <span>
                      Auto-Close Tahap 3: tutup paksa aplikasi pengganggu otomatis setelah 5+ menit (kecuali proses sistem Windows)
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-control bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover transition-colors"
                  >
                    Simpan Pengaturan
                  </button>
                  <button
                    type="button"
                    disabled={isTestingAi}
                    onClick={() => void handleTestAiConnection()}
                    className="min-h-[44px] rounded-control border border-line bg-canvas px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle transition-colors"
                  >
                    {isTestingAi ? "Menguji Koneksi..." : "Uji Koneksi AI"}
                  </button>
                  {settingsSavedNotice && (
                    <span
                      role="status"
                      className="text-xs font-semibold text-focus-ink"
                    >
                      {settingsSavedNotice}
                    </span>
                  )}
                </div>

                {aiTestResult && (
                  <div
                    role={aiTestResult.ok ? "status" : "alert"}
                    className={`rounded-control border p-3.5 text-xs space-y-2 ${
                      aiTestResult.ok
                        ? "border-focus-border bg-focus-bg text-focus-ink"
                        : "border-drift-border bg-drift-bg text-drift-ink"
                    }`}
                  >
                    <p className="font-semibold break-words">
                      {aiTestResult.message}
                    </p>
                    {aiTestResult.availableModels &&
                      aiTestResult.availableModels.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="font-medium">
                            Model yang tersedia untuk kunci API ini (klik untuk pakai):
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {aiTestResult.availableModels.map((modelName) => (
                              <button
                                key={modelName}
                                type="button"
                                onClick={() => {
                                  setDraftSettings({
                                    ...draftSettings,
                                    model: modelName,
                                  });
                                  setAiTestResult(null);
                                }}
                                className="min-h-[44px] rounded-control border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink hover:bg-subtle"
                              >
                                {modelName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                )}
              </form>
            </div>
          )}
        </main>

        <footer className="border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <span>
              Runtime:{" "}
              {inTauri
                ? "Tauri v2 Desktop (Sensor OS & Tangkapan RAM Aktif)"
                : "Pratinjau Web (Gunakan Panel Simulasi Sensor untuk Uji Alur)"}
            </span>
            <span>Privasi: Tangkapan layar diproses di RAM tanpa tulis ke disk.</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
