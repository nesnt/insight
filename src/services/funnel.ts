import type {
  ActiveWindowSample,
  AiSettings,
  FilterRule,
  FocusStatus,
} from "../types";
import { evaluateWithAi } from "./aiClient";
import { getCachedAiVerdict, setCachedAiVerdict } from "./db";
import { captureScreenInRam, isTauriRuntime } from "./tauriBridge";

export interface FunnelEvaluation {
  status: FocusStatus;
  reason: string;
  assistantReply: string;
  layerUsed: 1 | 2 | 3;
  fromCache?: boolean;
  errorNotice?: string;
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

const BUILTIN_PRIVACY_KEYWORDS = [
  "incognito",
  "inprivate",
  "private browsing",
  "bitwarden",
  "1password",
  "keepass",
  "password",
  "kata sandi",
  "otp",
  "internet banking",
  "klikbca",
  "livin",
];

const GENERIC_WINDOW_TITLES = new Set([
  "youtube",
  "new tab",
  "tab baru",
  "google chrome",
  "mozilla firefox",
  "microsoft edge",
  "brave",
  "x",
  "home / x",
  "discord",
]);

const CACHE_TTL_MS = 20 * 60 * 1000;

let lastScreenHash: string | null = null;
let lastVisualVerdict: FunnelEvaluation | null = null;

function buildCacheKey(goal: string, appName: string, title: string): string {
  const raw = `${goal.trim().toLowerCase()}||${appName
    .trim()
    .toLowerCase()}||${title.trim().toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `ck_${(hash >>> 0).toString(16)}`;
}

function matchesRule(
  sample: ActiveWindowSample,
  rule: FilterRule,
  nowMs: number
): boolean {
  if (rule.isTemporary && rule.expiresAt && rule.expiresAt < nowMs) {
    return false;
  }
  const needle = rule.pattern.trim().toLowerCase();
  if (!needle) return false;
  return (
    sample.appName.toLowerCase().includes(needle) ||
    sample.windowTitle.toLowerCase().includes(needle)
  );
}

export async function runSmartContextFunnel(params: {
  sample: ActiveWindowSample;
  sessionGoal: string;
  rules: FilterRule[];
  settings: AiSettings;
  recentHistory: string[];
}): Promise<FunnelEvaluation> {
  const { sample, sessionGoal, rules, settings, recentHistory } = params;
  const now = Date.now();
  const combinedLower = `${sample.appName} ${sample.windowTitle}`.toLowerCase();

  // Layer 1A: Privacy Bypass (highest priority, zero data leaves RAM/local)
  const hitPrivacyRule = rules.find(
    (r) => r.ruleType === "privacy_ignore" && matchesRule(sample, r, now)
  );
  const hitBuiltinPrivacy = BUILTIN_PRIVACY_KEYWORDS.find((kw) =>
    combinedLower.includes(kw)
  );
  if (hitPrivacyRule || hitBuiltinPrivacy) {
    const label = hitPrivacyRule?.pattern ?? hitBuiltinPrivacy ?? "layar sensitif";
    return {
      status: "privacy_paused",
      reason: `Jeda privasi otomatis aktif karena mendeteksi kata kunci "${label}". Tidak ada data dikirim ke AI.`,
      assistantReply: "Mode privasi aktif. Pelacakan dijeda sementara.",
      layerUsed: 1,
    };
  }

  // Layer 1B: Temporary 15-min Whitelist & Hard Whitelist
  const hitWhitelist = rules.find(
    (r) => r.ruleType === "whitelist" && matchesRule(sample, r, now)
  );
  if (hitWhitelist) {
    return {
      status: "focused",
      reason: hitWhitelist.isTemporary
        ? `Diizinkan sementara selama 15 menit (${hitWhitelist.pattern}).`
        : `Masuk daftar aplikasi kerja (${hitWhitelist.pattern}).`,
      assistantReply: "Selamat melanjutkan pekerjaan.",
      layerUsed: 1,
    };
  }

  // Layer 1C: Hard Blacklist
  const hitBlacklist = rules.find(
    (r) => r.ruleType === "blacklist" && matchesRule(sample, r, now)
  );
  if (hitBlacklist) {
    return {
      status: "distracted",
      reason: `Masuk daftar blokir distraksi (${hitBlacklist.pattern}).`,
      assistantReply: `Aplikasi ${sample.appName} ada di daftar distraksi. Siap kembali ke "${sessionGoal}"?`,
      layerUsed: 1,
    };
  }

  // Layer 1D: Local SQLite/Memory Cache (Alt+Tab 0 ms)
  const cacheKey = buildCacheKey(sessionGoal, sample.appName, sample.windowTitle);
  const cached = await getCachedAiVerdict(cacheKey);
  if (cached) {
    return {
      status: cached.status,
      reason: `${cached.reason} (Cache lokal)`,
      assistantReply: cached.assistantReply,
      layerUsed: 1,
      fromCache: true,
    };
  }

  // Layer 2: Text-First Context Check
  try {
    const layer2 = await evaluateWithAi(
      {
        sessionGoal,
        appName: sample.appName,
        windowTitle: sample.windowTitle,
        recentHistory,
      },
      settings
    );

    const normalizedTitle = sample.windowTitle.trim().toLowerCase();
    const isGenericTitle = GENERIC_WINDOW_TITLES.has(normalizedTitle);
    const shouldEscalateToLayer3 =
      settings.enableVisualLayer3 &&
      isTauriRuntime() &&
      (layer2.needs_screenshot || layer2.status === "ambiguous" || isGenericTitle) &&
      (settings.provider === "ollama" || Boolean(settings.apiKey.trim()));

    if (shouldEscalateToLayer3) {
      // Layer 3: Visual Fallback in RAM with 8x8 Perceptual Image Diff
      const shot = await captureScreenInRam();
      if (shot.perceptualHash === lastScreenHash && lastVisualVerdict) {
        return {
          ...lastVisualVerdict,
          reason: `${lastVisualVerdict.reason} (Layar identik, lewati kirim ulang gambar)`,
        };
      }

      const layer3 = await evaluateWithAi(
        {
          sessionGoal,
          appName: sample.appName,
          windowTitle: sample.windowTitle,
          recentHistory,
          screenshotBase64Jpeg: shot.base64Jpeg,
        },
        settings
      );

      const finalStatus: FocusStatus =
        layer3.status === "ambiguous" ? "focused" : layer3.status;
      const sumTokens = (
        a?: { promptTokens: number; completionTokens: number; totalTokens: number },
        b?: { promptTokens: number; completionTokens: number; totalTokens: number }
      ) =>
        a || b
          ? {
              promptTokens: (a?.promptTokens ?? 0) + (b?.promptTokens ?? 0),
              completionTokens:
                (a?.completionTokens ?? 0) + (b?.completionTokens ?? 0),
              totalTokens: (a?.totalTokens ?? 0) + (b?.totalTokens ?? 0),
            }
          : undefined;

      const verdict: FunnelEvaluation = {
        status: finalStatus,
        reason: layer3.reason,
        assistantReply: layer3.assistant_reply,
        layerUsed: 3,
        tokenUsage: sumTokens(layer2.tokenUsage, layer3.tokenUsage),
      };

      lastScreenHash = shot.perceptualHash;
      lastVisualVerdict = verdict;

      if (finalStatus === "focused" || finalStatus === "distracted") {
        await setCachedAiVerdict({
          cacheKey,
          status: finalStatus,
          reason: verdict.reason,
          assistantReply: verdict.assistantReply,
          expiresAt: now + CACHE_TTL_MS,
        });
      }
      return verdict;
    }

    const finalLayer2Status: FocusStatus =
      layer2.status === "ambiguous" ? "ambiguous" : layer2.status;

    if (finalLayer2Status === "focused" || finalLayer2Status === "distracted") {
      await setCachedAiVerdict({
        cacheKey,
        status: finalLayer2Status,
        reason: layer2.reason,
        assistantReply: layer2.assistant_reply,
        expiresAt: now + CACHE_TTL_MS,
      });
    }

    return {
      status: finalLayer2Status,
      reason: layer2.reason,
      assistantReply: layer2.assistant_reply,
      layerUsed: 2,
      tokenUsage: layer2.tokenUsage,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghubungi layanan AI.";
    return {
      status: "ambiguous",
      reason: "Koneksi AI terkendala, menunggu pengecekan berikutnya.",
      assistantReply: "Tetap fokus pada target sesimu.",
      layerUsed: 2,
      errorNotice: message,
    };
  }
}
