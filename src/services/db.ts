import type {
  ActivityLogEntry,
  AiSettings,
  CachedVerdict,
  FilterRule,
  FocusSessionRecord,
  ThemeMode,
} from "../types";
import { isTauriRuntime } from "./tauriBridge";

const DEFAULT_RULES: FilterRule[] = [
  { id: "rule-wl-1", pattern: "Visual Studio Code", ruleType: "whitelist" },
  { id: "rule-wl-2", pattern: "Code.exe", ruleType: "whitelist" },
  { id: "rule-wl-3", pattern: "WindowsTerminal", ruleType: "whitelist" },
  { id: "rule-wl-4", pattern: "idea64", ruleType: "whitelist" },
  { id: "rule-wl-5", pattern: "Figma", ruleType: "whitelist" },
  { id: "rule-bl-1", pattern: "steam.exe", ruleType: "blacklist" },
  { id: "rule-bl-2", pattern: "Valorant", ruleType: "blacklist" },
  { id: "rule-pv-1", pattern: "Incognito", ruleType: "privacy_ignore" },
  { id: "rule-pv-2", pattern: "InPrivate", ruleType: "privacy_ignore" },
  { id: "rule-pv-3", pattern: "Bitwarden", ruleType: "privacy_ignore" },
  { id: "rule-pv-4", pattern: "1Password", ruleType: "privacy_ignore" },
  { id: "rule-pv-5", pattern: "Password", ruleType: "privacy_ignore" },
  { id: "rule-pv-6", pattern: "OTP", ruleType: "privacy_ignore" },
  { id: "rule-pv-7", pattern: "Bank", ruleType: "privacy_ignore" },
];

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: "gemini",
  apiKey: "",
  model: "gemini-2.5-flash",
  ollamaBaseUrl: "http://localhost:11434",
  gracePeriodSeconds: 45,
  autoCloseAfterSeconds: 300,
  enableVisualLayer3: true,
  enableStage3Dimming: false,
  enableAutoCloseStage3: false,
};

const LS_KEYS = {
  sessions: "lf_sessions_v1",
  logs: "lf_activity_logs_v1",
  rules: "lf_rules_v1",
  cache: "lf_ai_cache_v1",
  settings: "lf_ai_settings_v1",
  theme: "lf_theme_v1",
};

type SqlDatabase = Awaited<ReturnType<typeof import("@tauri-apps/plugin-sql").default.load>>;
let sqlitePromise: Promise<SqlDatabase> | null = null;

async function getSqlite(): Promise<SqlDatabase> {
  if (!sqlitePromise) {
    sqlitePromise = (async () => {
      const Database = (await import("@tauri-apps/plugin-sql")).default;
      const db = await Database.load("sqlite:lensa_fokus.db");
      await db.execute(`
        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          goal_text TEXT NOT NULL,
          started_at INTEGER NOT NULL,
          ended_at INTEGER,
          focus_seconds INTEGER NOT NULL DEFAULT 0,
          distracted_seconds INTEGER NOT NULL DEFAULT 0,
          paused_seconds INTEGER NOT NULL DEFAULT 0
        );
      `);
      await db.execute(`
        CREATE TABLE IF NOT EXISTS activity_logs (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          app_name TEXT NOT NULL,
          window_title TEXT NOT NULL,
          status TEXT NOT NULL,
          reason TEXT NOT NULL DEFAULT '',
          layer_used INTEGER NOT NULL DEFAULT 1,
          duration_seconds INTEGER NOT NULL DEFAULT 0,
          timestamp INTEGER NOT NULL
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
      await db.execute(`
        CREATE TABLE IF NOT EXISTS rules (
          id TEXT PRIMARY KEY,
          pattern TEXT NOT NULL,
          rule_type TEXT NOT NULL
        );
      `);

      const existing = await db.select<Array<{ cnt: number }>>(
        "SELECT COUNT(*) as cnt FROM rules"
      );
      if ((existing[0]?.cnt ?? 0) === 0) {
        for (const r of DEFAULT_RULES) {
          await db.execute(
            "INSERT INTO rules (id, pattern, rule_type) VALUES ($1, $2, $3)",
            [r.id, r.pattern, r.ruleType]
          );
        }
      }
      return db;
    })();
  }
  return sqlitePromise;
}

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
  localStorage.setItem(key, JSON.stringify(value));
}

export async function loadRules(): Promise<FilterRule[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{ id: string; pattern: string; rule_type: FilterRule["ruleType"] }>
    >("SELECT id, pattern, rule_type FROM rules ORDER BY id ASC");
    return rows.map((r) => ({
      id: r.id,
      pattern: r.pattern,
      ruleType: r.rule_type,
    }));
  }
  const stored = readJson<FilterRule[] | null>(LS_KEYS.rules, null);
  if (!stored) {
    writeJson(LS_KEYS.rules, DEFAULT_RULES);
    return DEFAULT_RULES;
  }
  return stored;
}

export async function saveRule(rule: FilterRule): Promise<void> {
  if (rule.isTemporary) return;
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      "INSERT OR REPLACE INTO rules (id, pattern, rule_type) VALUES ($1, $2, $3)",
      [rule.id, rule.pattern, rule.ruleType]
    );
    return;
  }
  const current = await loadRules();
  const next = [...current.filter((r) => r.id !== rule.id), rule];
  writeJson(LS_KEYS.rules, next);
}

export async function deleteRule(ruleId: string): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute("DELETE FROM rules WHERE id = $1", [ruleId]);
    return;
  }
  const current = await loadRules();
  writeJson(
    LS_KEYS.rules,
    current.filter((r) => r.id !== ruleId)
  );
}

export async function loadSessions(): Promise<FocusSessionRecord[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        id: string;
        goal_text: string;
        started_at: number;
        ended_at: number | null;
        focus_seconds: number;
        distracted_seconds: number;
        paused_seconds: number;
      }>
    >(
      "SELECT id, goal_text, started_at, ended_at, focus_seconds, distracted_seconds, paused_seconds FROM sessions ORDER BY started_at DESC LIMIT 30"
    );
    return rows.map((r) => ({
      id: r.id,
      goalText: r.goal_text,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      focusSeconds: r.focus_seconds,
      distractedSeconds: r.distracted_seconds,
      pausedSeconds: r.paused_seconds,
    }));
  }
  return readJson<FocusSessionRecord[]>(LS_KEYS.sessions, []);
}

export async function upsertSessionRecord(session: FocusSessionRecord): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      `INSERT INTO sessions (id, goal_text, started_at, ended_at, focus_seconds, distracted_seconds, paused_seconds)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT(id) DO UPDATE SET
         ended_at = excluded.ended_at,
         focus_seconds = excluded.focus_seconds,
         distracted_seconds = excluded.distracted_seconds,
         paused_seconds = excluded.paused_seconds`,
      [
        session.id,
        session.goalText,
        session.startedAt,
        session.endedAt,
        session.focusSeconds,
        session.distractedSeconds,
        session.pausedSeconds,
      ]
    );
    return;
  }
  const list = readJson<FocusSessionRecord[]>(LS_KEYS.sessions, []);
  const idx = list.findIndex((s) => s.id === session.id);
  if (idx >= 0) {
    list[idx] = session;
  } else {
    list.unshift(session);
  }
  writeJson(LS_KEYS.sessions, list.slice(0, 30));
}

export async function loadRecentActivityLogs(limit = 40): Promise<ActivityLogEntry[]> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        id: string;
        session_id: string;
        app_name: string;
        window_title: string;
        status: ActivityLogEntry["status"];
        reason: string;
        layer_used: 1 | 2 | 3;
        duration_seconds: number;
        timestamp: number;
      }>
    >(
      "SELECT id, session_id, app_name, window_title, status, reason, layer_used, duration_seconds, timestamp FROM activity_logs ORDER BY timestamp DESC LIMIT $1",
      [limit]
    );
    return rows.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      appName: r.app_name,
      windowTitle: r.window_title,
      status: r.status,
      reason: r.reason,
      layerUsed: r.layer_used,
      durationSeconds: r.duration_seconds,
      timestamp: r.timestamp,
    }));
  }
  return readJson<ActivityLogEntry[]>(LS_KEYS.logs, []).slice(0, limit);
}

/**
 * Aggregated write (Audit Fix #5): updates duration_seconds on the active row
 * rather than inserting a new SQLite row on every 2-second poll.
 */
export async function upsertActivityLog(entry: ActivityLogEntry): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      `INSERT INTO activity_logs (id, session_id, app_name, window_title, status, reason, layer_used, duration_seconds, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT(id) DO UPDATE SET
         status = excluded.status,
         reason = excluded.reason,
         layer_used = excluded.layer_used,
         duration_seconds = excluded.duration_seconds`,
      [
        entry.id,
        entry.sessionId,
        entry.appName,
        entry.windowTitle,
        entry.status,
        entry.reason,
        entry.layerUsed,
        entry.durationSeconds,
        entry.timestamp,
      ]
    );
    return;
  }
  const list = readJson<ActivityLogEntry[]>(LS_KEYS.logs, []);
  const idx = list.findIndex((l) => l.id === entry.id);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  writeJson(LS_KEYS.logs, list.slice(0, 120));
}

export async function getCachedAiVerdict(cacheKey: string): Promise<CachedVerdict | null> {
  const now = Date.now();
  if (isTauriRuntime()) {
    const db = await getSqlite();
    const rows = await db.select<
      Array<{
        cache_key: string;
        status: "focused" | "distracted";
        reason: string;
        assistant_reply: string;
        expires_at: number;
      }>
    >("SELECT cache_key, status, reason, assistant_reply, expires_at FROM ai_cache WHERE cache_key = $1", [
      cacheKey,
    ]);
    const hit = rows[0];
    if (!hit) return null;
    if (hit.expires_at < now) {
      await db.execute("DELETE FROM ai_cache WHERE cache_key = $1", [cacheKey]);
      return null;
    }
    return {
      cacheKey: hit.cache_key,
      status: hit.status,
      reason: hit.reason,
      assistantReply: hit.assistant_reply,
      expiresAt: hit.expires_at,
    };
  }
  const map = readJson<Record<string, CachedVerdict>>(LS_KEYS.cache, {});
  const hit = map[cacheKey];
  if (!hit) return null;
  if (hit.expiresAt < now) {
    delete map[cacheKey];
    writeJson(LS_KEYS.cache, map);
    return null;
  }
  return hit;
}

export async function setCachedAiVerdict(verdict: CachedVerdict): Promise<void> {
  if (isTauriRuntime()) {
    const db = await getSqlite();
    await db.execute(
      `INSERT OR REPLACE INTO ai_cache (cache_key, status, reason, assistant_reply, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        verdict.cacheKey,
        verdict.status,
        verdict.reason,
        verdict.assistantReply,
        verdict.expiresAt,
      ]
    );
    return;
  }
  const map = readJson<Record<string, CachedVerdict>>(LS_KEYS.cache, {});
  map[verdict.cacheKey] = verdict;
  writeJson(LS_KEYS.cache, map);
}

export async function loadAiSettings(): Promise<AiSettings> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const saved = await store.get<AiSettings>("aiSettings");
    return saved ? { ...DEFAULT_AI_SETTINGS, ...saved } : DEFAULT_AI_SETTINGS;
  }
  const saved = readJson<Partial<AiSettings>>(LS_KEYS.settings, {});
  return { ...DEFAULT_AI_SETTINGS, ...saved };
}

export async function saveAiSettings(settings: AiSettings): Promise<void> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    await store.set("aiSettings", settings);
    await store.save();
    return;
  }
  writeJson(LS_KEYS.settings, settings);
}

export async function loadThemePreference(): Promise<ThemeMode> {
  if (isTauriRuntime()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load("settings.json", { autoSave: true });
    const saved = await store.get<ThemeMode>("themeMode");
    if (saved === "light" || saved === "dark") return saved;
  } else {
    const saved = localStorage.getItem(LS_KEYS.theme);
    if (saved === "light" || saved === "dark") return saved;
  }
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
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
  localStorage.setItem(LS_KEYS.theme, theme);
}
