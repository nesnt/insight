export type ThemeMode = 'light' | 'dark';

export type TabId = 'home' | 'sessions' | 'focus-desk' | 'rules' | 'summary' | 'settings';

export type SettingsSubTab = 'ai' | 'pomodoro' | 'permissions';

export interface WorkTaskItem {
  id: string;
  title: string;
  completed: boolean;
  isCurrent: boolean;
}

export interface WorkSession {
  id: string;
  title: string;
  description: string;
  tasks: WorkTaskItem[];
  createdAt: string;
}

export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';

export type ActivityClassification = 'focus' | 'distraction' | 'privacy' | 'break_paused';

export type FunnelLayer =
  | 'L1_PRIVACY'
  | 'L1_RULE'
  | 'L1_CACHE'
  | 'L1_TEMP_ALLOW'
  | 'L1_SELF'
  | 'L2_TEXT'
  | 'L3_VISUAL'
  | 'BREAK_PAUSED';

export type EscalationStage = 'none' | 'grace' | 'stage1' | 'stage2' | 'stage3';

export type RuleCategory = 'whitelist' | 'blacklist' | 'privacy';

export type AIProviderId = 'gemini' | 'openai' | 'ollama';

export interface RuleItem {
  id: string;
  category: RuleCategory;
  pattern: string;
  note?: string;
  createdAt: string;
}

export interface WindowSample {
  id: string;
  label: string;
  appName: string;
  processName: string;
  windowTitle: string;
  processId?: number;
  timestampMs?: number;
  categoryHint: 'work' | 'ambiguous' | 'distraction' | 'privacy' | 'system';
  visualSceneSummary?: string;
  perceptualHash?: string;
}

export interface FunnelCacheEntry {
  key: string;
  classification: Exclude<ActivityClassification, 'break_paused'>;
  reason: string;
  sourceLayer: FunnelLayer;
  reminderMessage?: string;
  cachedAtMs: number;
}

export interface TempAllowEntry {
  key: string;
  appName: string;
  windowTitle: string;
  expiresAtMs: number;
}

export interface FunnelDecision {
  classification: ActivityClassification;
  layer: FunnelLayer;
  layerBadge: 'L1' | 'L2' | 'L3' | 'Jeda';
  layerLabel: string;
  reason: string;
  reminderMessage: string;
  latencyMs: number;
  usedAI: boolean;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  pHashReused?: boolean;
}

export interface AggregatedLogEntry {
  id: string;
  appName: string;
  processName: string;
  windowTitle: string;
  classification: ActivityClassification;
  layerBadge: 'L1' | 'L2' | 'L3' | 'Jeda';
  layerLabel: string;
  reason: string;
  durationSec: number;
  switchCount: number;
  lastSeenAt: string;
}

export interface SessionRecord {
  id: string;
  target: string;
  description?: string;
  startedAt: string;
  endedAt: string;
  focusSec: number;
  distractedSec: number;
  privacySec: number;
  completedCycles: number;
  completedTasks?: number;
  totalTasks?: number;
  topDistractors: Array<{ appName: string; durationSec: number }>;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  aiCalls: number;
}

export type BrowserCloseMode = 'tab' | 'window';

export type GazeStatus =
  | 'off'
  | 'loading'
  | 'focused'
  | 'looking_down'
  | 'looking_away'
  | 'no_face'
  | 'error';

export interface AppSettings {
  gracePeriodSec: number;
  autoCloseDelaySec: number;
  pomodoroFocusMin: number;
  pomodoroShortBreakMin: number;
  pomodoroLongBreakMin: number;
  pomodoroCyclesBeforeLongBreak: number;
  enableLayer3Visual: boolean;
  enableStage3Border: boolean;
  enableStage3AutoClose: boolean;
  enableSoundNotifications: boolean;
  enableGazeDetection: boolean;
  gazeAwayToleranceSec: number;
  browserCloseMode: BrowserCloseMode;
  aiProvider: AIProviderId;
  aiModel: string;
  apiKey: string;
  ollamaEndpoint: string;
  useLocalHeuristicFallback: boolean;
}

export interface DailySummaryMetrics {
  focusScorePercent: number;
  totalFocusSec: number;
  totalDistractedSec: number;
  totalPrivacySec: number;
  topDistractingApps: Array<{ appName: string; durationSec: number; sharePercent: number }>;
  totalSessions: number;
}
