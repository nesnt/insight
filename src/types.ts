export type ThemeMode = "light" | "dark";

export type FocusStatus =
  | "idle"
  | "focused"
  | "distracted"
  | "ambiguous"
  | "privacy_paused";

export type EscalationStage = 0 | 1 | 2 | 3;

export type RuleType = "whitelist" | "blacklist" | "privacy_ignore";

export interface FilterRule {
  id: string;
  pattern: string;
  ruleType: RuleType;
  isTemporary?: boolean;
  expiresAt?: number;
}

export type AiProvider = "gemini" | "openai" | "ollama";

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  model: string;
  ollamaBaseUrl: string;
  gracePeriodSeconds: number;
  autoCloseAfterSeconds: number;
  enableVisualLayer3: boolean;
  enableStage3Dimming: boolean;
  enableAutoCloseStage3: boolean;
}

export interface ActiveWindowSample {
  appName: string;
  windowTitle: string;
  processId: number;
  timestampMs: number;
}

export interface ScreenCapturePayload {
  base64Jpeg: string;
  mimeType: string;
  width: number;
  height: number;
  perceptualHash: string;
}

export interface TokenUsageSummary {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  requestCount: number;
}

export interface AiClassificationResult {
  status: "focused" | "distracted" | "ambiguous";
  confidence: number;
  needs_screenshot: boolean;
  reason: string;
  assistant_reply: string;
  layerUsed: 1 | 2 | 3;
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface ActivityLogEntry {
  id: string;
  sessionId: string;
  appName: string;
  windowTitle: string;
  status: FocusStatus;
  reason: string;
  layerUsed: 1 | 2 | 3;
  durationSeconds: number;
  timestamp: number;
}

export interface FocusSessionRecord {
  id: string;
  goalText: string;
  startedAt: number;
  endedAt: number | null;
  focusSeconds: number;
  distractedSeconds: number;
  pausedSeconds: number;
}

export interface CachedVerdict {
  cacheKey: string;
  status: "focused" | "distracted";
  reason: string;
  assistantReply: string;
  expiresAt: number;
}
