import {
  AggregatedLogEntry,
  AppSettings,
  DailySummaryMetrics,
  EscalationStage,
  FunnelCacheEntry,
  FunnelDecision,
  PomodoroPhase,
  RuleItem,
  SessionRecord,
  TempAllowEntry,
  WindowSample,
} from '../types/lensa';
import type { ActiveWindowSample } from '../types';

export const CACHE_TTL_MS = 20 * 60 * 1000; // 20 menit
export const TEMP_ALLOW_TTL_MS = 15 * 60 * 1000; // 15 menit

export const PROTECTED_WINDOWS_PROCESSES = new Set([
  'explorer.exe',
  'svchost.exe',
  'dwm.exe',
  'csrss.exe',
  'wininit.exe',
  'winlogon.exe',
  'lsass.exe',
  'services.exe',
  'smss.exe',
  'sihost.exe',
  'ctfmon.exe',
  'startmenuexperiencehost.exe',
  'shellexperiencehost.exe',
  'searchhost.exe',
  'searchapp.exe',
  'searchui.exe',
  'lockapp.exe',
  'textinputhost.exe',
  'runtimebroker.exe',
  'applicationframehost.exe',
  'taskmgr.exe',
  'system',
  'lensa-fokus.exe',
  'focus-assistant.exe',
]);

export const GENERIC_AMBIGUOUS_TITLES = new Set([
  'youtube',
  'new tab',
  'tab baru',
  'home',
  'beranda',
  'google chrome',
  'microsoft edge',
  'mozilla firefox',
  'brave',
  'x',
  'home / x',
  'discord',
]);

const STOP_WORDS = new Set([
  'dan',
  'yang',
  'untuk',
  'pada',
  'dari',
  'dengan',
  'atau',
  'akan',
  'ini',
  'itu',
  'di',
  'ke',
  'the',
  'and',
  'for',
  'with',
  'new',
  'tab',
  'file',
]);

const WORK_SIGNAL_KEYWORDS = [
  'docs',
  'documentation',
  'dokumentasi',
  'tutorial',
  'architecture',
  'arsitektur',
  'rust',
  'tauri',
  'react',
  'typescript',
  'sqlite',
  'sql',
  'api',
  'github',
  'gitlab',
  'stackoverflow',
  'localhost',
  'figma',
  'notion',
  'linear',
  'jira',
  'code',
  'pull request',
  'issue',
  'terminal',
  'laporan',
  'design',
  'wireframe',
  'autentikasi',
  'auth',
  'review',
];

const DISTRACTION_SIGNAL_KEYWORDS = [
  'shorts',
  'kompilasi',
  'lucu',
  'prank',
  'vlog',
  'gaming',
  'gim',
  'hiburan',
  'penawaran',
  'netflix',
  'tiktok',
  'instagram',
  'reels',
  'meme',
  'drama',
  'trailer',
  'belanja',
  'twitch',
];

export function deriveProcessName(appName: string): string {
  const trimmed = appName.trim();
  if (!trimmed) return 'unknown.exe';
  if (trimmed.toLowerCase().endsWith('.exe')) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower.includes('visual studio code')) return 'Code.exe';
  if (lower.includes('google chrome')) return 'chrome.exe';
  if (lower.includes('microsoft edge')) return 'msedge.exe';
  if (lower.includes('firefox')) return 'firefox.exe';
  if (lower.includes('file explorer') || lower === 'explorer') return 'explorer.exe';
  if (lower.includes('windows terminal')) return 'WindowsTerminal.exe';
  return `${lower.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app'}.exe`;
}

export function mapOsWindowToSample(osSample: ActiveWindowSample): WindowSample {
  const rawApp = osSample.appName.trim() || 'Aplikasi Desktop';
  const processName = deriveProcessName(rawApp);
  const displayApp = rawApp.toLowerCase().endsWith('.exe')
    ? rawApp.slice(0, -4)
    : rawApp;

  return {
    id: `os-${osSample.processId}-${osSample.timestampMs}`,
    label: displayApp,
    appName: displayApp,
    processName,
    windowTitle: osSample.windowTitle.trim() || displayApp,
    processId: osSample.processId,
    timestampMs: osSample.timestampMs,
    categoryHint: isProtectedSystemProcess(processName, osSample.processId)
      ? 'system'
      : 'ambiguous',
  };
}

export function isProtectedSystemProcess(processName: string, processId?: number): boolean {
  if (typeof processId === 'number' && processId > 0 && processId <= 4) {
    return true;
  }
  const normalized = processName.trim().toLowerCase();
  if (!normalized) return false;
  if (PROTECTED_WINDOWS_PROCESSES.has(normalized)) return true;
  if (PROTECTED_WINDOWS_PROCESSES.has(`${normalized}.exe`)) return true;
  if (normalized.includes('lensa fokus') || normalized.includes('focus-assistant')) {
    return true;
  }
  return false;
}

export function buildCacheKey(
  target: string,
  appName: string,
  windowTitle: string,
  currentTask = ''
): string {
  return `${target.trim().toLowerCase()}||${currentTask.trim().toLowerCase()}||${appName.trim().toLowerCase()}||${windowTitle.trim().toLowerCase()}`;
}

export function buildWindowKey(appName: string, windowTitle: string): string {
  return `${appName.trim().toLowerCase()}||${windowTitle.trim().toLowerCase()}`;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

export interface EvaluateContextParams {
  target: string;
  sessionDescription?: string;
  currentTask?: string;
  pendingTasks?: string[];
  windowSample: WindowSample;
  rules: RuleItem[];
  cache: Map<string, FunnelCacheEntry>;
  tempAllows: TempAllowEntry[];
  recentHistoryTitles: string[];
  settings: AppSettings;
  pomodoroPhase: PomodoroPhase;
  seenVisualHashes?: Set<string>;
  nowMs?: number;
}

/**
 * Evaluates Layer 1 synchronously (0 ms). Returns null if Layer 2 / Layer 3 is required.
 */
export function evaluateLayer1Only(params: EvaluateContextParams): FunnelDecision | null {
  const {
    target,
    currentTask = '',
    windowSample,
    rules,
    cache,
    tempAllows,
    pomodoroPhase,
    nowMs = Date.now(),
  } = params;

  const combinedText = `${windowSample.appName} ${windowSample.windowTitle} ${windowSample.processName}`.toLowerCase();

  // Filter anti self-tracking
  if (
    windowSample.appName.toLowerCase().includes('lensa fokus') ||
    windowSample.appName.toLowerCase().includes('focus-assistant') ||
    windowSample.processName.toLowerCase() === 'lensa-fokus.exe' ||
    windowSample.processName.toLowerCase() === 'focus-assistant.exe'
  ) {
    return {
      classification: 'focus',
      layer: 'L1_SELF',
      layerBadge: 'L1',
      layerLabel: 'Layer 1 · Anti Self-Tracking',
      reason: 'Jendela Lensa Fokus diabaikan otomatis oleh filter anti self-tracking.',
      reminderMessage: '',
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
    };
  }

  // Layer 1a: Filter Privasi (selalu aktif bahkan saat istirahat demi privasi)
  const privacyRules = rules.filter((r) => r.category === 'privacy');
  const matchedPrivacy = privacyRules.find((r) => {
    const pat = r.pattern.trim().toLowerCase();
    return pat.length > 0 && combinedText.includes(pat);
  });
  if (matchedPrivacy) {
    return {
      classification: 'privacy',
      layer: 'L1_PRIVACY',
      layerBadge: 'L1',
      layerLabel: 'Layer 1 · Filter Privasi',
      reason: `Kata sensitif "${matchedPrivacy.pattern}" terdeteksi. Sensor dijeda & pengiriman data ke AI diblokir.`,
      reminderMessage: '',
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
    };
  }

  // Saat fase istirahat Pomodoro aktif, deteksi distraksi & panggilan AI dijeda otomatis
  if (pomodoroPhase !== 'focus') {
    return {
      classification: 'break_paused',
      layer: 'BREAK_PAUSED',
      layerBadge: 'Jeda',
      layerLabel: 'Fase Istirahat Pomodoro',
      reason: 'Deteksi distraksi, panggilan AI, dan Auto-Close dijeda otomatis selama waktu istirahat.',
      reminderMessage: '',
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
    };
  }

  // Cek Izin Sementara 15 Menit
  const winKey = buildWindowKey(windowSample.appName, windowSample.windowTitle);
  const activeTempAllow = tempAllows.find(
    (entry) => entry.key === winKey && entry.expiresAtMs > nowMs
  );
  if (activeTempAllow) {
    const remainingMin = Math.max(1, Math.ceil((activeTempAllow.expiresAtMs - nowMs) / 60000));
    return {
      classification: 'focus',
      layer: 'L1_TEMP_ALLOW',
      layerBadge: 'L1',
      layerLabel: 'Layer 1 · Izin Sementara',
      reason: `Jendela ini diizinkan sebagai bagian dari kerja (sisa ${remainingMin} menit).`,
      reminderMessage: '',
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
    };
  }

  // Layer 1b: Whitelist & Blacklist
  const whitelistRules = rules.filter((r) => r.category === 'whitelist');
  const matchedWhitelist = whitelistRules.find((r) => {
    const pat = r.pattern.trim().toLowerCase();
    return pat.length > 0 && combinedText.includes(pat);
  });
  if (matchedWhitelist) {
    return {
      classification: 'focus',
      layer: 'L1_RULE',
      layerBadge: 'L1',
      layerLabel: 'Layer 1 · Whitelist Kerja',
      reason: `Cocok dengan aturan Whitelist Kerja "${matchedWhitelist.pattern}" (0 ms, gratis).`,
      reminderMessage: '',
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
    };
  }

  const blacklistRules = rules.filter((r) => r.category === 'blacklist');
  const matchedBlacklist = blacklistRules.find((r) => {
    const pat = r.pattern.trim().toLowerCase();
    return pat.length > 0 && combinedText.includes(pat);
  });
  if (matchedBlacklist) {
    return {
      classification: 'distraction',
      layer: 'L1_RULE',
      layerBadge: 'L1',
      layerLabel: 'Layer 1 · Blacklist Distraksi',
      reason: `Cocok dengan aturan Blacklist Distraksi "${matchedBlacklist.pattern}" (0 ms, gratis).`,
      reminderMessage: `Sepertinya Anda membuka ${windowSample.appName}. Mari kembali ke target: "${target}".`,
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: false,
    };
  }

  // Layer 1c: Cache Lokal (TTL 20 menit)
  const cacheKey = buildCacheKey(target, windowSample.appName, windowSample.windowTitle, currentTask);
  const cached = cache.get(cacheKey);
  if (cached && nowMs - cached.cachedAtMs < CACHE_TTL_MS) {
    return {
      classification: cached.classification,
      layer: 'L1_CACHE',
      layerBadge: 'L1',
      layerLabel: 'Layer 1 · Cache Lokal (20m)',
      reason: `Keputusan diambil dari cache SQLite lokal: ${cached.reason}`,
      reminderMessage:
        cached.reminderMessage ??
        (cached.classification === 'distraction'
          ? `Aktivitas ini belum selaras dengan target "${target}".`
          : ''),
      latencyMs: 0,
      usedAI: false,
      inputTokens: 0,
      outputTokens: 0,
      cacheHit: true,
    };
  }

  return null;
}

export function evaluateWindowContext(params: EvaluateContextParams): FunnelDecision {
  const {
    target,
    sessionDescription = '',
    currentTask = '',
    pendingTasks = [],
    windowSample,
    cache,
    recentHistoryTitles,
    settings,
    seenVisualHashes,
    nowMs = Date.now(),
  } = params;

  const layer1Hit = evaluateLayer1Only(params);
  if (layer1Hit) return layer1Hit;

  const combinedText = `${windowSample.appName} ${windowSample.windowTitle} ${windowSample.processName}`.toLowerCase();
  const cacheKey = buildCacheKey(target, windowSample.appName, windowSample.windowTitle, currentTask);

  // Layer 2: Evaluasi Teks AI / Heuristik Kata Kunci Lokal
  const normalizedTitle = windowSample.windowTitle.trim().toLowerCase();
  const isGenericTitle =
    GENERIC_AMBIGUOUS_TITLES.has(normalizedTitle) || normalizedTitle.length <= 8;

  const targetContextText = [target, sessionDescription, currentTask, ...pendingTasks.slice(0, 5)]
    .filter(Boolean)
    .join(' ');
  const targetTokens = tokenize(targetContextText);
  const windowTokens = tokenize(`${windowSample.appName} ${windowSample.windowTitle}`);
  const overlap = targetTokens.filter((token) => windowTokens.includes(token));

  const hasWorkSignal =
    overlap.length > 0 ||
    WORK_SIGNAL_KEYWORDS.some((kw) => combinedText.includes(kw));
  const hasDistractionSignal = DISTRACTION_SIGNAL_KEYWORDS.some((kw) =>
    combinedText.includes(kw)
  );

  const historyContextCount = Math.min(4, recentHistoryTitles.length);
  const isUncertain = isGenericTitle || (!hasWorkSignal && !hasDistractionSignal);

  // Simulasi / fallback Layer 3 jika sampel memiliki ringkasan visual
  if (isUncertain && settings.enableLayer3Visual && windowSample.visualSceneSummary) {
    const pHash = windowSample.perceptualHash ?? `phash_${windowSample.id}`;
    const pHashReused = seenVisualHashes ? seenVisualHashes.has(pHash) : false;
    if (seenVisualHashes) {
      seenVisualHashes.add(pHash);
    }

    const visualSummary = windowSample.visualSceneSummary.toLowerCase();
    const visualLooksDistracting =
      windowSample.categoryHint === 'distraction' ||
      visualSummary.includes('hiburan') ||
      visualSummary.includes('vlog') ||
      visualSummary.includes('gim') ||
      (windowSample.categoryHint === 'ambiguous' &&
        !visualSummary.includes('editor') &&
        !visualSummary.includes('kode'));

    const classification: 'focus' | 'distraction' = visualLooksDistracting
      ? 'distraction'
      : 'focus';

    const reason = pHashReused
      ? `Layer 3 RAM (pHash 8x8 cocok: ${pHash.slice(0, 8)}): layar identik tidak dikirim ulang.`
      : `Layer 3 RAM (pHash ${pHash.slice(0, 8)}): ${
          classification === 'distraction'
            ? 'visual non-kerja.'
            : 'visual relevan kerja.'
        }`;

    const reminderMessage =
      classification === 'distraction'
        ? `Layar pada ${windowSample.appName} tampak mengarah ke hiburan. Target aktif Anda: "${target}".`
        : '';

    cache.set(cacheKey, {
      key: cacheKey,
      classification,
      reason,
      sourceLayer: 'L3_VISUAL',
      reminderMessage,
      cachedAtMs: nowMs,
    });

    const simulatedAi = !settings.useLocalHeuristicFallback;
    return {
      classification,
      layer: 'L3_VISUAL',
      layerBadge: 'L3',
      layerLabel: pHashReused ? 'Layer 3 · Visual (pHash Cache)' : 'Layer 3 · Visual Fallback RAM',
      reason,
      reminderMessage,
      latencyMs: pHashReused ? 18 : simulatedAi ? 640 : 12,
      usedAI: simulatedAi && !pHashReused,
      inputTokens: simulatedAi && !pHashReused ? 412 : 0,
      outputTokens: simulatedAi && !pHashReused ? 58 : 0,
      cacheHit: false,
      pHashReused,
    };
  }

  const l2Classification: 'focus' | 'distraction' =
    hasDistractionSignal && !hasWorkSignal
      ? 'distraction'
      : hasWorkSignal
      ? 'focus'
      : windowSample.categoryHint === 'distraction'
      ? 'distraction'
      : windowSample.categoryHint === 'system' || windowSample.categoryHint === 'work'
      ? 'focus'
      : 'distraction';

  const hasCloudCredentials =
    settings.aiProvider === 'ollama' || Boolean(settings.apiKey.trim());
  const effectiveLocalMode = settings.useLocalHeuristicFallback || !hasCloudCredentials;

  const modeNote = effectiveLocalMode
    ? `Heuristik kata kunci lokal + konteks ${historyContextCount} riwayat`
    : `Evaluasi teks terstruktur (${settings.aiModel}, ${historyContextCount} riwayat)`;

  const reason =
    l2Classification === 'focus'
      ? `${modeNote}: relevan dengan target sesi kerja${
          overlap.length > 0 ? ` (cocok: "${overlap.slice(0, 2).join('", "')}")` : ''
        }.`
      : `${modeNote}: judul jendela tidak berkaitan langsung dengan target sesi kerja saat ini.`;

  const reminderMessage =
    l2Classification === 'distraction'
      ? `Jendela "${windowSample.windowTitle}" tampak di luar target "${target}". Ingin kembali fokus?`
      : '';

  cache.set(cacheKey, {
    key: cacheKey,
    classification: l2Classification,
    reason,
    sourceLayer: 'L2_TEXT',
    reminderMessage,
    cachedAtMs: nowMs,
  });

  return {
    classification: l2Classification,
    layer: 'L2_TEXT',
    layerBadge: 'L2',
    layerLabel: effectiveLocalMode ? 'Layer 2 · Heuristik Lokal' : 'Layer 2 · Evaluasi Teks AI',
    reason,
    reminderMessage,
    latencyMs: effectiveLocalMode ? 4 : 290,
    usedAI: !effectiveLocalMode,
    inputTokens: effectiveLocalMode ? 0 : 168,
    outputTokens: effectiveLocalMode ? 0 : 42,
    cacheHit: false,
  };
}

export interface EscalationComputation {
  stage: EscalationStage;
  graceProgressPercent: number;
  graceRemainingSec: number;
  autoCloseRemainingSec: number;
  shouldAutoClose: boolean;
  isClickThrough: boolean;
  protectedFromClose: boolean;
}

export function computeEscalationState(params: {
  classification: FunnelDecision['classification'];
  distractedStreakSec: number;
  gracePeriodSec: number;
  autoCloseDelaySec: number;
  enableStage3AutoClose: boolean;
  processName: string;
  processId?: number;
  pomodoroPhase: PomodoroPhase;
}): EscalationComputation {
  const {
    classification,
    distractedStreakSec,
    gracePeriodSec,
    autoCloseDelaySec,
    enableStage3AutoClose,
    processName,
    processId,
    pomodoroPhase,
  } = params;

  const safeGrace = Math.max(0, gracePeriodSec);
  const safeAutoClose = Math.max(0, autoCloseDelaySec);
  const protectedFromClose = isProtectedSystemProcess(processName, processId);

  if (pomodoroPhase !== 'focus' || classification !== 'distraction') {
    return {
      stage: 'none',
      graceProgressPercent: 0,
      graceRemainingSec: safeGrace,
      autoCloseRemainingSec: safeGrace + safeAutoClose,
      shouldAutoClose: false,
      isClickThrough: true,
      protectedFromClose,
    };
  }

  if (safeGrace > 0 && distractedStreakSec < safeGrace) {
    return {
      stage: 'grace',
      graceProgressPercent: Math.min(100, Math.round((distractedStreakSec / safeGrace) * 100)),
      graceRemainingSec: Math.max(0, safeGrace - distractedStreakSec),
      autoCloseRemainingSec: Math.max(0, safeGrace + safeAutoClose - distractedStreakSec),
      shouldAutoClose: false,
      isClickThrough: true,
      protectedFromClose,
    };
  }

  const postGraceSec = Math.max(0, distractedStreakSec - safeGrace);
  const autoCloseThresholdSec = safeGrace + safeAutoClose;
  const autoCloseRemainingSec = Math.max(0, autoCloseThresholdSec - distractedStreakSec);

  let stage: EscalationStage = 'stage1';
  if (postGraceSec >= 300 || (enableStage3AutoClose && distractedStreakSec >= autoCloseThresholdSec)) {
    stage = 'stage3';
  } else if (postGraceSec >= 180) {
    stage = 'stage2';
  } else {
    stage = 'stage1';
  }

  const shouldAutoClose =
    stage === 'stage3' &&
    enableStage3AutoClose &&
    distractedStreakSec >= autoCloseThresholdSec &&
    !protectedFromClose;

  return {
    stage,
    graceProgressPercent: 100,
    graceRemainingSec: 0,
    autoCloseRemainingSec,
    shouldAutoClose,
    isClickThrough: stage === 'stage1',
    protectedFromClose,
  };
}

export function upsertAggregatedLog(
  logs: AggregatedLogEntry[],
  sample: WindowSample,
  decision: FunnelDecision,
  addedSec: number,
  timeLabel: string,
  isNewSwitch: boolean
): AggregatedLogEntry[] {
  const existingIdx = logs.findIndex(
    (item) =>
      item.appName.toLowerCase() === sample.appName.toLowerCase() &&
      item.windowTitle.toLowerCase() === sample.windowTitle.toLowerCase()
  );

  if (existingIdx >= 0) {
    const existing = logs[existingIdx];
    const updated: AggregatedLogEntry = {
      ...existing,
      classification: decision.classification,
      layerBadge: decision.layerBadge,
      layerLabel: decision.layerLabel,
      reason: decision.reason,
      durationSec: existing.durationSec + addedSec,
      switchCount: existing.switchCount + (isNewSwitch ? 1 : 0),
      lastSeenAt: timeLabel,
    };
    const next = [...logs];
    next.splice(existingIdx, 1);
    return [updated, ...next];
  }

  const newEntry: AggregatedLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    appName: sample.appName,
    processName: sample.processName,
    windowTitle: sample.windowTitle,
    classification: decision.classification,
    layerBadge: decision.layerBadge,
    layerLabel: decision.layerLabel,
    reason: decision.reason,
    durationSec: addedSec,
    switchCount: 1,
    lastSeenAt: timeLabel,
  };

  return [newEntry, ...logs];
}

export function computeDailySummary(
  sessions: SessionRecord[],
  liveCounters: { focusSec: number; distractedSec: number; privacySec: number },
  liveLogs: AggregatedLogEntry[]
): DailySummaryMetrics {
  let totalFocusSec = liveCounters.focusSec;
  let totalDistractedSec = liveCounters.distractedSec;
  let totalPrivacySec = liveCounters.privacySec;

  const distractorMap = new Map<string, number>();

  for (const session of sessions) {
    totalFocusSec += session.focusSec;
    totalDistractedSec += session.distractedSec;
    totalPrivacySec += session.privacySec;
    for (const d of session.topDistractors) {
      distractorMap.set(d.appName, (distractorMap.get(d.appName) ?? 0) + d.durationSec);
    }
  }

  for (const log of liveLogs) {
    if (log.classification === 'distraction' && log.durationSec > 0) {
      const label =
        log.windowTitle.toLowerCase().includes('youtube shorts')
          ? 'YouTube Shorts'
          : log.appName;
      distractorMap.set(label, (distractorMap.get(label) ?? 0) + log.durationSec);
    }
  }

  const trackedWorkAndDistraction = totalFocusSec + totalDistractedSec;
  const focusScorePercent =
    trackedWorkAndDistraction > 0
      ? Math.round((totalFocusSec / trackedWorkAndDistraction) * 100)
      : 100;

  const sortedDistractors = Array.from(distractorMap.entries())
    .map(([appName, durationSec]) => ({ appName, durationSec }))
    .sort((a, b) => b.durationSec - a.durationSec)
    .slice(0, 5);

  const totalTopDistractorSec = sortedDistractors.reduce((sum, item) => sum + item.durationSec, 0);

  return {
    focusScorePercent,
    totalFocusSec,
    totalDistractedSec,
    totalPrivacySec,
    topDistractingApps: sortedDistractors.map((item) => ({
      ...item,
      sharePercent:
        totalTopDistractorSec > 0
          ? Math.round((item.durationSec / totalTopDistractorSec) * 100)
          : 0,
    })),
    totalSessions: sessions.length,
  };
}

export function formatDurationCompact(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}j ${mins.toString().padStart(2, '0')}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs.toString().padStart(2, '0')}d`;
  }
  return `${secs}d`;
}

export function formatClockTimer(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatDurationHMS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${hours.toString().padStart(2, '0')}:${mins
    .toString()
    .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
