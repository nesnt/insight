import type {
  AppSettings,
  FunnelCacheEntry,
  FunnelDecision,
  PomodoroPhase,
  RuleItem,
  TempAllowEntry,
  WindowSample,
} from "../types/lensa";
import {
  buildCacheKey,
  evaluateLayer1Only,
  evaluateWindowContext,
  GENERIC_AMBIGUOUS_TITLES,
} from "../engine/funnel";
import { evaluateWithAi } from "./aiClient";
import { persistFunnelCacheEntry } from "./db";
import { captureScreenInRam, isTauriRuntime } from "./tauriBridge";

let lastRamScreenHash: string | null = null;
let lastRamVisualDecision: FunnelDecision | null = null;

/**
 * Full 3-Layer Funnel integrating Layer 1 (0 ms rules/privacy/cache),
 * Layer 2 (real LLM structured JSON or local heuristic fallback),
 * and Layer 3 (RAM 1024px JPEG + 8x8 perceptual hash via Rust xcap).
 */
export async function evaluateWindowWithBackendFunnel(params: {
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
  seenVisualHashes: Set<string>;
}): Promise<FunnelDecision> {
  const {
    target,
    sessionDescription,
    currentTask,
    pendingTasks,
    windowSample,
    cache,
    recentHistoryTitles,
    settings,
    seenVisualHashes,
  } = params;

  // Layer 1 synchronous check (0 ms, 0 tokens)
  const layer1 = evaluateLayer1Only(params);
  if (layer1) {
    return layer1;
  }

  const canCallLiveAi =
    !settings.useLocalHeuristicFallback &&
    (settings.aiProvider === "ollama" || Boolean(settings.apiKey.trim()));

  if (!canCallLiveAi) {
    const localDecision = evaluateWindowContext(params);
    const cacheKey = buildCacheKey(
      target,
      windowSample.appName,
      windowSample.windowTitle,
      currentTask
    );
    const entry = cache.get(cacheKey);
    if (entry) {
      void persistFunnelCacheEntry(entry);
    }
    return localDecision;
  }

  const startedAt = performance.now();
  const cacheKey = buildCacheKey(
    target,
    windowSample.appName,
    windowSample.windowTitle,
    currentTask
  );

  try {
    const layer2 = await evaluateWithAi(
      {
        sessionGoal: target,
        sessionDescription,
        currentTask,
        pendingTasks,
        appName: windowSample.appName,
        windowTitle: windowSample.windowTitle,
        recentHistory: recentHistoryTitles,
      },
      settings
    );

    const normalizedTitle = windowSample.windowTitle.trim().toLowerCase();
    const isGenericTitle =
      GENERIC_AMBIGUOUS_TITLES.has(normalizedTitle) || normalizedTitle.length <= 8;

    const shouldEscalateToLayer3 =
      settings.enableLayer3Visual &&
      isTauriRuntime() &&
      (layer2.needs_screenshot || layer2.status === "ambiguous" || isGenericTitle);

    if (shouldEscalateToLayer3) {
      const shot = await captureScreenInRam();
      if (seenVisualHashes.size >= 200 && !seenVisualHashes.has(shot.perceptualHash)) {
        const oldest = seenVisualHashes.values().next().value;
        if (oldest !== undefined) seenVisualHashes.delete(oldest);
      }
      seenVisualHashes.add(shot.perceptualHash);

      if (shot.perceptualHash === lastRamScreenHash && lastRamVisualDecision) {
        const elapsedReuse = Math.max(1, Math.round(performance.now() - startedAt));
        return {
          ...lastRamVisualDecision,
          layerLabel: "Layer 3 · Visual (pHash Cache)",
          reason: `Layer 3 RAM (pHash 8x8 cocok: ${shot.perceptualHash.slice(0, 8)}): layar identik tidak dikirim ulang.`,
          latencyMs: elapsedReuse,
          usedAI: false,
          inputTokens: layer2.tokenUsage?.promptTokens ?? 0,
          outputTokens: layer2.tokenUsage?.completionTokens ?? 0,
          pHashReused: true,
        };
      }

      const layer3 = await evaluateWithAi(
        {
          sessionGoal: target,
          sessionDescription,
          currentTask,
          pendingTasks,
          appName: windowSample.appName,
          windowTitle: windowSample.windowTitle,
          recentHistory: recentHistoryTitles,
          screenshotBase64Jpeg: shot.base64Jpeg,
        },
        settings
      );

      const elapsedL3 = Math.max(1, Math.round(performance.now() - startedAt));
      const classification: "focus" | "distraction" =
        layer3.status === "distracted" ? "distraction" : "focus";

      const inputTokens =
        (layer2.tokenUsage?.promptTokens ?? 0) +
        (layer3.tokenUsage?.promptTokens ?? 0);
      const outputTokens =
        (layer2.tokenUsage?.completionTokens ?? 0) +
        (layer3.tokenUsage?.completionTokens ?? 0);

      const reminderMessage =
        classification === "distraction" ? layer3.assistant_reply : "";

      const decision: FunnelDecision = {
        classification,
        layer: "L3_VISUAL",
        layerBadge: "L3",
        layerLabel: "Layer 3 · Visual Fallback RAM",
        reason: `${layer3.reason} (pHash ${shot.perceptualHash.slice(0, 8)})`,
        reminderMessage,
        latencyMs: elapsedL3,
        usedAI: true,
        inputTokens,
        outputTokens,
        cacheHit: false,
        pHashReused: false,
      };

      lastRamScreenHash = shot.perceptualHash;
      lastRamVisualDecision = decision;

      const cacheEntry: FunnelCacheEntry = {
        key: cacheKey,
        classification,
        reason: decision.reason,
        sourceLayer: "L3_VISUAL",
        reminderMessage,
        cachedAtMs: Date.now(),
      };
      cache.set(cacheKey, cacheEntry);
      await persistFunnelCacheEntry(cacheEntry);

      return decision;
    }

    const elapsedL2 = Math.max(1, Math.round(performance.now() - startedAt));
    const classification: "focus" | "distraction" =
      layer2.status === "distracted" ? "distraction" : "focus";
    const reminderMessage =
      classification === "distraction" ? layer2.assistant_reply : "";

    const decision: FunnelDecision = {
      classification,
      layer: "L2_TEXT",
      layerBadge: "L2",
      layerLabel: "Layer 2 · Evaluasi Teks AI",
      reason: layer2.reason,
      reminderMessage,
      latencyMs: elapsedL2,
      usedAI: true,
      inputTokens: layer2.tokenUsage?.promptTokens ?? 0,
      outputTokens: layer2.tokenUsage?.completionTokens ?? 0,
      cacheHit: false,
    };

    if (layer2.status !== "ambiguous") {
      const cacheEntry: FunnelCacheEntry = {
        key: cacheKey,
        classification,
        reason: decision.reason,
        sourceLayer: "L2_TEXT",
        reminderMessage,
        cachedAtMs: Date.now(),
      };
      cache.set(cacheKey, cacheEntry);
      await persistFunnelCacheEntry(cacheEntry);
    }

    return decision;
  } catch (err) {
    // Graceful fallback to local heuristic if AI network/API fails so tracking never stalls
    const errMsg = err instanceof Error ? err.message : "Koneksi AI gagal";
    const fallback = evaluateWindowContext({
      ...params,
      settings: { ...settings, useLocalHeuristicFallback: true },
    });
    return {
      ...fallback,
      reason: `${fallback.reason} (Fallback lokal karena ${errMsg})`,
    };
  }
}
