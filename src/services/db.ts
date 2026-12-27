import type {
  AggregatedLogEntry,
  AppSettings,
  FunnelCacheEntry,
  RuleCategory,
  RuleItem,
  SessionRecord,
  ThemeMode,
  TokenUsage,
  WorkSession,
} from "../types/lensa";
import { DEFAULT_SETTINGS } from "../data/seed";
import { CACHE_TTL_MS } from "../engine/funnel";
import { isTauriRuntime } from "./tauriBridge";

const LS_PREFIX = "lensa_fokus_v3_";

const LS_KEYS = {
  theme: `${LS_PREFIX}theme`,
  settings: `${LS_PREFIX}settings`,
  rules: `${LS_PREFIX}rules`,
  workSessions: `${LS_PREFIX}work_sessions`,
  activeSessionId: `${LS_PREFIX}active_session_id`,
  savedSessions: `${LS_PREFIX}saved_sessions`,
  aggregatedLogs: `${LS_PREFIX}aggregated_logs`,
  tokenUsage: `${LS_PREFIX}token_usage`,
  aiCache: `${LS_PREFIX}ai_cache`,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota limits
  }
}

function normalizeRuleCategory(raw: string): RuleCategory {
  if (raw === "blacklist") return "blacklist";
  if (raw === "privacy" || raw === "privacy_ignore") return "privacy";
  return "whitelist";
}

type SqlDatabase = Awaited<
  ReturnType<typeof import("@tauri-apps/plugin-sql").default.load>
>;
let sqlitePromise: Promise<SqlDatabase> | null = null;

async function getSqlite(): Promise<SqlDatabase> {
  if (!sqlitePromise) {
    sqlitePromise = (async () => {
      const Database = (await import("@tauri-apps/plugin-sql")).default;
      const db = await Database.load("sqlite:lensa_fokus.db");

      await db.execute(`
        CREATE TABLE IF NOT EXISTS rules (
          id TEXT PRIMARY KEY,
          pattern TEXT NOT NULL,
          rule_type TEXT NOT NULL,
          note TEXT,
          created_at TEXT
        );
      `);

      // Seamless migration if existing table lacked note / created_at
      try {
        await db.execute("ALTER TABLE rules ADD COLUMN note TEXT;");
      } catch {
        // Column already exists
      }
      try {
        await db.execute("ALTER TABLE rules ADD COLUMN created_at TEXT;");
      } catch {
        // Column already exists
      }

      await db.execute(`
        CREATE TABLE IF NOT EXISTS work_sessions (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          tasks_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL
        );
      `);

      await db.execute(`
        CREATE TABLE IF NOT EXISTS saved_sessions (
          id TEXT PRIMARY KEY,
          target TEXT NOT NULL,
          description TEXT,
          started_at TEXT NOT NULL,
          ended_at TEXT NOT NULL,
          focus_sec INTEGER NOT NULL DEFAULT 0,
          distracted_sec INTEGER NOT NULL DEFAULT 0,
          privacy_sec INTEGER NOT NULL DEFAULT 0,
          completed_cycles INTEGER NOT NULL DEFAULT 1,
          completed_tasks INTEGER,
          total_tasks INTEGER,
          top_distractors_json TEXT NOT NULL DEFAULT '[]',
          created_ms INTEGER NOT NULL
        );
      `);

      await db.execute(`
        CREATE TABLE IF NOT EXISTS aggregated_logs (
          id TEXT PRIMARY KEY,
          app_name TEXT NOT NULL,
          process_name TEXT NOT NULL,
          window_title TEXT NOT NULL,
          classification TEXT NOT NULL,
          layer_badge TEXT NOT NULL,
          layer_label TEXT NOT NULL,
          reason TEXT NOT NULL,
          duration_sec INTEGER NOT NULL DEFAULT 0,
          switch_count INTEGER NOT NULL DEFAULT 1,
          last_seen_at TEXT NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0
        );
      `);

      await db.execute(`
        CREATE TABLE IF NOT EXISTS ai_cache (
          cache_key TEXT PRIMARY KEY,
          status TEXT NOT NULL,
          reason TEXT NOT NULL,
          assistant_reply TEXT NOT NULL,
          expires_at INTEGER NOT NULL
        );
      `);

      // One-time clean slate reset so previously seeded demo data is cleared once.
      const { load } = await import("@tauri-apps/plugin-store");
      const store = await load("settings.json", { autoSave: true });
      const didFreshStart = await store.get<boolean>("freshStartV3");
      if (!didFreshStart) {
        await db.execute("DELETE FROM rules");
        await db.execute("DELETE FROM work_sessions");
        await db.execute("DELETE FROM saved_sessions");
        await db.execute("DELETE FROM aggregated_logs");
        await db.execute("DELETE FROM ai_cache");
        await store.set("activeWorkSessionId", "");
        await store.set("tokenUsage", {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          aiCalls: 0,
        });
        await store.set("freshStartV3", true);
        await store.save();
      }

      return db;
    })();
  }
  return sqlitePromise;
}

export async function loadThemePreference(): Promise<ThemeMode> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const saved = await store.get<ThemeMode>("themeMode");
    if (saved === "light" || saved === "dark") return saved;
  } else {
    const saved = readJson<ThemeMode | null>(LS_KEYS.theme, null);
    if (saved === "light" || saved === "dark") return saved;
  }
  return "light";
}

export async function saveThemePreference(theme: ThemeMode): Promise<void> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    await store.set("themeMode", theme);
    await store.save();
    return;
  }
  writeJson(LS_KEYS.theme, theme);
}

export async function loadAppSettings(): Promise<AppSettings> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const saved = await store.get<Partial<AppSettings>>("appSettings");
    if (saved) {
      return { ...DEFAULT_SETTINGS, ...saved };
    }
    // Check legacy aiSettings key for smooth upgrade
    const legacy = await store.get<Record<string, unknown>>("aiSettings");
    if (legacy) {
      const migrated: AppSettings = {
        ...DEFAULT_SETTINGS,
        aiProvider: (legacy.provider as AppSettings["aiProvider"]) ?? DEFAULT_SETTINGS.aiProvider,
        apiKey: typeof legacy.apiKey === "string" ? legacy.apiKey : "",
        aiModel: typeof legacy.model === "string" ? legacy.model : DEFAULT_SETTINGS.aiModel,
        ollamaEndpoint:
          typeof legacy.ollamaBaseUrl === "string"
            ? legacy.ollamaBaseUrl
            : DEFAULT_SETTINGS.ollamaEndpoint,
        gracePeriodSec:
          typeof legacy.gracePeriodSeconds === "number"
            ? legacy.gracePeriodSeconds
            : DEFAULT_SETTINGS.gracePeriodSec,
        autoCloseDelaySec:
          typeof legacy.autoCloseAfterSeconds === "number"
            ? legacy.autoCloseAfterSeconds
            : DEFAULT_SETTINGS.autoCloseDelaySec,
        enableLayer3Visual:
          typeof legacy.enableVisualLayer3 === "boolean"
            ? legacy.enableVisualLayer3
            : DEFAULT_SETTINGS.enableLayer3Visual,
        enableStage3Border:
          typeof legacy.enableStage3Dimming === "boolean"
            ? legacy.enableStage3Dimming
            : DEFAULT_SETTINGS.enableStage3Border,
        enableStage3AutoClose:
          typeof legacy.enableAutoCloseStage3 === "boolean"
            ? legacy.enableAutoCloseStage3
            : DEFAULT_SETTINGS.enableStage3AutoClose,
        pomodoroFocusMin:
          typeof legacy.pomodoroFocusMinutes === "number"
            ? legacy.pomodoroFocusMinutes
            : DEFAULT_SETTINGS.pomodoroFocusMin,
        pomodoroShortBreakMin:
          typeof legacy.pomodoroShortBreakMinutes === "number"
            ? legacy.pomodoroShortBreakMinutes
            : DEFAULT_SETTINGS.pomodoroShortBreakMin,
        pomodoroLongBreakMin:
          typeof legacy.pomodoroLongBreakMinutes === "number"
            ? legacy.pomodoroLongBreakMinutes
            : DEFAULT_SETTINGS.pomodoroLongBreakMin,
        pomodoroCyclesBeforeLongBreak:
          typeof legacy.pomodoroCyclesBeforeLongBreak === "number"
            ? legacy.pomodoroCyclesBeforeLongBreak
            : DEFAULT_SETTINGS.pomodoroCyclesBeforeLongBreak,
        useLocalHeuristicFallback:
          typeof legacy.apiKey === "string" && legacy.apiKey.trim().length > 0
            ? false
            : DEFAULT_SETTINGS.useLocalHeuristicFallback,
      };
      await store.set("appSettings", migrated);
      await store.save();
      return migrated;
    }
    return DEFAULT_SETTINGS;
  }

  const saved = readJson<Partial<AppSettings>>(LS_KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    await store.set("appSettings", settings);
    await store.save();
    return;
  }
  writeJson(LS_KEYS.settings, settings);
}

export async function loadRules(): Promise<RuleItem[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        id: string;
        pattern: string;
        rule_type: string;
        note: string | null;
        created_at: string | null;
      }>
    >("SELECT id, pattern, rule_type, note, created_at FROM rules ORDER BY created_at DESC, id ASC");
    return rows.map((r) => ({
      id: r.id,
      category: normalizeRuleCategory(r.rule_type),
      pattern: r.pattern,
      note: r.note ?? undefined,
      createdAt: r.created_at ?? new Date().toISOString(),
    }));
  }

  const stored = readJson<RuleItem[] | null>(LS_KEYS.rules, null);
  return Array.isArray(stored) ? stored : [];
}

export async function upsertRule(rule: RuleItem): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      "INSERT OR REPLACE INTO rules (id, pattern, rule_type, note, created_at) VALUES ($1, $2, $3, $4, $5)",
      [rule.id, rule.pattern, rule.category, rule.note ?? null, rule.createdAt]
    );
    return;
  }
  const current = await loadRules();
  const idx = current.findIndex((r) => r.id === rule.id);
  const next =
    idx >= 0
      ? current.map((r) => (r.id === rule.id ? rule : r))
      : [rule, ...current];
  writeJson(LS_KEYS.rules, next);
}

export async function deleteRuleById(id: string): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM rules WHERE id = $1", [id]);
    return;
  }
  const current = await loadRules();
  writeJson(
    LS_KEYS.rules,
    current.filter((r) => r.id !== id)
  );
}

export async function loadWorkSessions(): Promise<WorkSession[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        id: string;
        title: string;
        description: string;
        tasks_json: string;
        created_at: string;
      }>
    >("SELECT id, title, description, tasks_json, created_at FROM work_sessions ORDER BY created_at DESC");
    return rows.map((r) => {
      let tasks: WorkSession["tasks"] = [];
      try {
        tasks = JSON.parse(r.tasks_json);
      } catch {
        tasks = [];
      }
      return {
        id: r.id,
        title: r.title,
        description: r.description,
        tasks: Array.isArray(tasks) ? tasks : [],
        createdAt: r.created_at,
      };
    });
  }

  const stored = readJson<WorkSession[] | null>(LS_KEYS.workSessions, null);
  return Array.isArray(stored) ? stored : [];
}

export async function saveWorkSessions(sessions: WorkSession[]): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const existing = await db.select<Array<{ id: string }>>(
      "SELECT id FROM work_sessions"
    );
    const keepIds = new Set(sessions.map((s) => s.id));
    for (const row of existing) {
      if (!keepIds.has(row.id)) {
        await db.execute("DELETE FROM work_sessions WHERE id = $1", [row.id]);
      }
    }
    for (const ws of sessions) {
      await db.execute(
        `INSERT OR REPLACE INTO work_sessions (id, title, description, tasks_json, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [ws.id, ws.title, ws.description, JSON.stringify(ws.tasks), ws.createdAt]
      );
    }
    return;
  }
  writeJson(LS_KEYS.workSessions, sessions);
}

export async function loadActiveWorkSessionId(): Promise<string> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const saved = await store.get<string>("activeWorkSessionId");
    return saved || "";
  }
  return readJson<string>(LS_KEYS.activeSessionId, "");
}

export async function saveActiveWorkSessionId(sessionId: string): Promise<void> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    await store.set("activeWorkSessionId", sessionId);
    await store.save();
    return;
  }
  writeJson(LS_KEYS.activeSessionId, sessionId);
}

export async function loadSavedSessionRecords(): Promise<SessionRecord[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        id: string;
        target: string;
        description: string | null;
        started_at: string;
        ended_at: string;
        focus_sec: number;
        distracted_sec: number;
        privacy_sec: number;
        completed_cycles: number;
        completed_tasks: number | null;
        total_tasks: number | null;
        top_distractors_json: string;
      }>
    >(
      `SELECT id, target, description, started_at, ended_at, focus_sec, distracted_sec, privacy_sec,
              completed_cycles, completed_tasks, total_tasks, top_distractors_json
       FROM saved_sessions
       ORDER BY created_ms DESC
       LIMIT 50`
    );
    return rows.map((r) => {
      let topDistractors: SessionRecord["topDistractors"] = [];
      try {
        topDistractors = JSON.parse(r.top_distractors_json);
      } catch {
        topDistractors = [];
      }
      return {
        id: r.id,
        target: r.target,
        description: r.description ?? undefined,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        focusSec: r.focus_sec,
        distractedSec: r.distracted_sec,
        privacySec: r.privacy_sec,
        completedCycles: r.completed_cycles,
        completedTasks: r.completed_tasks ?? undefined,
        totalTasks: r.total_tasks ?? undefined,
        topDistractors: Array.isArray(topDistractors) ? topDistractors : [],
      };
    });
  }

  const stored = readJson<SessionRecord[] | null>(LS_KEYS.savedSessions, null);
  return Array.isArray(stored) ? stored : [];
}

export async function insertSavedSessionRecord(record: SessionRecord): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      `INSERT OR REPLACE INTO saved_sessions (
        id, target, description, started_at, ended_at, focus_sec, distracted_sec, privacy_sec,
        completed_cycles, completed_tasks, total_tasks, top_distractors_json, created_ms
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        record.id,
        record.target,
        record.description ?? null,
        record.startedAt,
        record.endedAt,
        record.focusSec,
        record.distractedSec,
        record.privacySec,
        record.completedCycles,
        record.completedTasks ?? null,
        record.totalTasks ?? null,
        JSON.stringify(record.topDistractors),
        Date.now(),
      ]
    );
    return;
  }
  const current = await loadSavedSessionRecords();
  writeJson(LS_KEYS.savedSessions, [record, ...current].slice(0, 50));
}

export async function deleteSavedSessionRecord(id: string): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM saved_sessions WHERE id = $1", [id]);
    return;
  }
  const current = await loadSavedSessionRecords();
  writeJson(
    LS_KEYS.savedSessions,
    current.filter((s) => s.id !== id)
  );
}

export async function loadAggregatedLogs(): Promise<AggregatedLogEntry[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        id: string;
        app_name: string;
        process_name: string;
        window_title: string;
        classification: AggregatedLogEntry["classification"];
        layer_badge: AggregatedLogEntry["layerBadge"];
        layer_label: string;
        reason: string;
        duration_sec: number;
        switch_count: number;
        last_seen_at: string;
      }>
    >(
      `SELECT id, app_name, process_name, window_title, classification, layer_badge, layer_label,
              reason, duration_sec, switch_count, last_seen_at
       FROM aggregated_logs
       ORDER BY sort_order ASC
       LIMIT 80`
    );
    return rows.map((r) => ({
      id: r.id,
      appName: r.app_name,
      processName: r.process_name,
      windowTitle: r.window_title,
      classification: r.classification,
      layerBadge: r.layer_badge,
      layerLabel: r.layer_label,
      reason: r.reason,
      durationSec: r.duration_sec,
      switchCount: r.switch_count,
      lastSeenAt: r.last_seen_at,
    }));
  }

  const stored = readJson<AggregatedLogEntry[] | null>(LS_KEYS.aggregatedLogs, null);
  return Array.isArray(stored) ? stored : [];
}

export async function saveAggregatedLogs(logs: AggregatedLogEntry[]): Promise<void> {
  const capped = logs.slice(0, 80);
  if (isTauriRuntime()) {
    const db = await getSqlite();
    for (let i = 0; i < capped.length; i++) {
      const entry = capped[i];
      await db.execute(
        `INSERT OR REPLACE INTO aggregated_logs (
          id, app_name, process_name, window_title, classification, layer_badge, layer_label,
          reason, duration_sec, switch_count, last_seen_at, sort_order
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          entry.id,
          entry.appName,
          entry.processName,
          entry.windowTitle,
          entry.classification,
          entry.layerBadge,
          entry.layerLabel,
          entry.reason,
          entry.durationSec,
          entry.switchCount,
          entry.lastSeenAt,
          i,
        ]
      );
    }
    await db.execute("DELETE FROM aggregated_logs WHERE sort_order >= $1", [
      capped.length,
    ]);
    return;
  }
  writeJson(LS_KEYS.aggregatedLogs, capped);
}

export async function loadTokenUsage(): Promise<TokenUsage> {
  const defaultUsage: TokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    aiCalls: 0,
  };

  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const saved = await store.get<TokenUsage>("tokenUsage");
    return saved ?? defaultUsage;
  }
  return readJson<TokenUsage>(LS_KEYS.tokenUsage, defaultUsage);
}

export async function saveTokenUsage(usage: TokenUsage): Promise<void> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    await store.set("tokenUsage", usage);
    await store.save();
    return;
  }
  writeJson(LS_KEYS.tokenUsage, usage);
}

export async function loadPersistentFunnelCache(): Promise<Map<string, FunnelCacheEntry>> {
  const now = Date.now();
  const map = new Map<string, FunnelCacheEntry>();

  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM ai_cache WHERE expires_at < $1", [now]);
    const rows = await db.select<
      Array<{
        cache_key: string;
        status: "focus" | "distraction" | "focused" | "distracted";
        reason: string;
        assistant_reply: string;
        expires_at: number;
      }>
    >("SELECT cache_key, status, reason, assistant_reply, expires_at FROM ai_cache");

    for (const row of rows) {
      const classification =
        row.status === "distraction" || row.status === "distracted"
          ? "distraction"
          : "focus";
      map.set(row.cache_key, {
        key: row.cache_key,
        classification,
        reason: row.reason,
        sourceLayer: "L2_TEXT",
        reminderMessage: row.assistant_reply,
        cachedAtMs: Math.max(0, row.expires_at - CACHE_TTL_MS),
      });
    }
    return map;
  }

  const stored = readJson<Record<string, FunnelCacheEntry>>(LS_KEYS.aiCache, {});
  for (const [key, entry] of Object.entries(stored)) {
    if (now - entry.cachedAtMs < CACHE_TTL_MS) {
      map.set(key, entry);
    }
  }
  return map;
}

export async function persistFunnelCacheEntry(entry: FunnelCacheEntry): Promise<void> {
  const expiresAt = entry.cachedAtMs + CACHE_TTL_MS;
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      `INSERT OR REPLACE INTO ai_cache (cache_key, status, reason, assistant_reply, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        entry.key,
        entry.classification,
        entry.reason,
        entry.reminderMessage ?? "",
        expiresAt,
      ]
    );
    return;
  }

  const stored = readJson<Record<string, FunnelCacheEntry>>(LS_KEYS.aiCache, {});
  stored[entry.key] = entry;
  writeJson(LS_KEYS.aiCache, stored);
}

export async function clearPersistentFunnelCache(): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM ai_cache");
    return;
  }
  localStorage.removeItem(LS_KEYS.aiCache);
}

export async function replaceAllRules(rules: RuleItem[]): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM rules");
    for (const r of rules) {
      await db.execute(
        "INSERT OR REPLACE INTO rules (id, pattern, rule_type, note, created_at) VALUES ($1, $2, $3, $4, $5)",
        [r.id, r.pattern, r.category, r.note ?? null, r.createdAt]
      );
    }
    return;
  }
  writeJson(LS_KEYS.rules, rules);
}

export async function replaceAllSavedSessions(records: SessionRecord[]): Promise<void> {
  const capped = records.slice(0, 50);
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM saved_sessions");
    const baseMs = Date.now();
    for (let i = 0; i < capped.length; i++) {
      const record = capped[i];
      await db.execute(
        `INSERT OR REPLACE INTO saved_sessions (
          id, target, description, started_at, ended_at, focus_sec, distracted_sec, privacy_sec,
          completed_cycles, completed_tasks, total_tasks, top_distractors_json, created_ms
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          record.id,
          record.target,
          record.description ?? null,
          record.startedAt,
          record.endedAt,
          record.focusSec,
          record.distractedSec,
          record.privacySec,
          record.completedCycles,
          record.completedTasks ?? null,
          record.totalTasks ?? null,
          JSON.stringify(record.topDistractors ?? []),
          baseMs - i,
        ]
      );
    }
    return;
  }
  writeJson(LS_KEYS.savedSessions, capped);
}

export async function replaceAllAggregatedLogs(logs: AggregatedLogEntry[]): Promise<void> {
  const capped = logs.slice(0, 80);
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM aggregated_logs");
    for (let i = 0; i < capped.length; i++) {
      const entry = capped[i];
      await db.execute(
        `INSERT OR REPLACE INTO aggregated_logs (
          id, app_name, process_name, window_title, classification, layer_badge, layer_label,
          reason, duration_sec, switch_count, last_seen_at, sort_order
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          entry.id,
          entry.appName,
          entry.processName,
          entry.windowTitle,
          entry.classification,
          entry.layerBadge,
          entry.layerLabel,
          entry.reason,
          entry.durationSec,
          entry.switchCount,
          entry.lastSeenAt,
          i,
        ]
      );
    }
    await db.execute("DELETE FROM aggregated_logs WHERE sort_order >= $1", [
      capped.length,
    ]);
    return;
  }
  writeJson(LS_KEYS.aggregatedLogs, capped);
}
