import type { AiClassificationResult, AiSettings } from "../types";
import { corsSafeFetch } from "./tauriBridge";

interface ContextRequestInput {
  sessionGoal: string;
  appName: string;
  windowTitle: string;
  recentHistory: string[];
  screenshotBase64Jpeg?: string;
}

const SYSTEM_INSTRUCTION = `Kamu adalah asisten fokus kerja yang tenang, objektif, dan menghargai pengguna.
Tugasmu membandingkan aktivitas layar saat ini dengan Target Sesi Kerja pengguna.
Kembalikan HANYA JSON valid dengan struktur persis:
{
  "status": "focused" | "distracted" | "ambiguous",
  "confidence": angka 0.0 sampai 1.0,
  "needs_screenshot": boolean (true HANYA jika teks judul terlalu umum seperti "YouTube" atau "New Tab" dan belum ada gambar),
  "reason": "penjelasan singkat 1 kalimat bahasa Indonesia tanpa tanda em-dash",
  "assistant_reply": "sapaan pengingat singkat 1 kalimat bahasa Indonesia yang tenang dan sopan jika distracted, atau dukungan singkat jika focused"
}`;

function parseStructuredOutput(
  rawText: string,
  layerUsed: 2 | 3
): AiClassificationResult {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "");

  const parsed = JSON.parse(cleaned) as Partial<AiClassificationResult>;
  const status =
    parsed.status === "focused" ||
    parsed.status === "distracted" ||
    parsed.status === "ambiguous"
      ? parsed.status
      : "ambiguous";

  return {
    status,
    confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0.7,
    needs_screenshot:
      layerUsed === 3 ? false : Boolean(parsed.needs_screenshot),
    reason:
      typeof parsed.reason === "string" && parsed.reason.trim().length > 0
        ? parsed.reason.replace(/\u2014/g, ",")
        : "Klasifikasi konteks selesai.",
    assistant_reply:
      typeof parsed.assistant_reply === "string" &&
      parsed.assistant_reply.trim().length > 0
        ? parsed.assistant_reply.replace(/\u2014/g, ",")
        : "Mari kembali ke target sesi kerja saat ini.",
    layerUsed,
  };
}

export function heuristicFallbackContext(
  input: ContextRequestInput
): AiClassificationResult {
  const combined = `${input.appName} ${input.windowTitle}`.toLowerCase();
  const goalTokens = input.sessionGoal
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const distractionSignals = [
    "shorts",
    "tiktok",
    "instagram",
    "netflix",
    "twitch",
    "meme",
    "reels",
    "watch?v=",
    "explore",
  ];
  const workSignals = [
    "docs",
    "documentation",
    "github",
    "stackoverflow",
    "localhost",
    "tauri",
    "rust",
    "react",
    "sql",
    "pull request",
    "issue",
    "tutorial",
  ];

  const matchesGoal = goalTokens.some((token) => combined.includes(token));
  const hasWorkSignal = workSignals.some((w) => combined.includes(w));
  const hasDistraction = distractionSignals.some((d) => combined.includes(d));

  if (matchesGoal || (hasWorkSignal && !hasDistraction)) {
    return {
      status: "focused",
      confidence: 0.78,
      needs_screenshot: false,
      reason: "Judul jendela selaras dengan kata kunci target sesi (heuristik lokal tanpa API Key).",
      assistant_reply: "Tetap tenang pada alur kerjamu.",
      layerUsed: 2,
    };
  }

  if (hasDistraction) {
    return {
      status: "distracted",
      confidence: 0.82,
      needs_screenshot: false,
      reason: "Terdeteksi pola hiburan di luar target sesi (heuristik lokal tanpa API Key).",
      assistant_reply: `Jendela ini tampak di luar target "${input.sessionGoal}". Mau kembali melanjutkan?`,
      layerUsed: 2,
    };
  }

  return {
    status: "ambiguous",
    confidence: 0.5,
    needs_screenshot: false,
    reason: "Judul jendela belum cukup spesifik (tambahkan API Key AI di Pengaturan untuk evaluasi konteks penuh).",
    assistant_reply: "Pastikan tab ini masih mendukung target kerjamu.",
    layerUsed: 2,
  };
}

export async function evaluateWithAi(
  input: ContextRequestInput,
  settings: AiSettings
): Promise<AiClassificationResult> {
  const layerUsed: 2 | 3 = input.screenshotBase64Jpeg ? 3 : 2;

  if (settings.provider !== "ollama" && !settings.apiKey.trim()) {
    return heuristicFallbackContext(input);
  }

  const userPrompt = [
    `Target Sesi Kerja: "${input.sessionGoal}"`,
    `Aplikasi Aktif: "${input.appName}"`,
    `Judul Jendela: "${input.windowTitle}"`,
    input.recentHistory.length > 0
      ? `Riwayat Jendela Terakhir: ${input.recentHistory.slice(0, 4).join(" -> ")}`
      : "Riwayat Jendela Terakhir: (baru memulai sesi)",
    input.screenshotBase64Jpeg
      ? "Gambar terlampir adalah tangkapan layar saat ini (Layer 3). Tentukan status akhir dengan needs_screenshot: false."
      : "Evaluasi dari teks judul terlebih dahulu (Layer 2). Set needs_screenshot: true hanya jika judul terlalu kabur.",
  ].join("\n");

  if (settings.provider === "gemini") {
    const model = (settings.model.trim() || "gemini-2.5-flash").replace(
      /^models\//i,
      ""
    );
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(settings.apiKey.trim())}`;

    const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
    if (input.screenshotBase64Jpeg) {
      parts.push({
        inline_data: {
          mime_type: "image/jpeg",
          data: input.screenshotBase64Jpeg,
        },
      });
    }

    const res = await corsSafeFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const detail = await readApiErrorDetail(res);
      throw new Error(`Gemini API HTTP ${res.status}: ${detail}`);
    }
    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!rawText) {
      throw new Error("Respons Gemini kosong.");
    }
    const result = parseStructuredOutput(rawText, layerUsed);
    const promptTokens = Number(data?.usageMetadata?.promptTokenCount ?? 0);
    const completionTokens = Number(
      data?.usageMetadata?.candidatesTokenCount ?? 0
    );
    const totalTokens = Number(
      data?.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens
    );
    result.tokenUsage = { promptTokens, completionTokens, totalTokens };
    return result;
  }

  if (settings.provider === "openai") {
    const model = settings.model.trim() || "gpt-4o-mini";
    const userContent: Array<Record<string, unknown>> = [
      { type: "text", text: userPrompt },
    ];
    if (input.screenshotBase64Jpeg) {
      userContent.push({
        type: "image_url",
        image_url: {
          url: `data:image/jpeg;base64,${input.screenshotBase64Jpeg}`,
        },
      });
    }

    const res = await corsSafeFetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_INSTRUCTION },
          { role: "user", content: userContent },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI API merespons HTTP ${res.status}`);
    }
    const data = await res.json();
    const rawText: string = data?.choices?.[0]?.message?.content ?? "";
    const result = parseStructuredOutput(rawText, layerUsed);
    const promptTokens = Number(data?.usage?.prompt_tokens ?? 0);
    const completionTokens = Number(data?.usage?.completion_tokens ?? 0);
    const totalTokens = Number(
      data?.usage?.total_tokens ?? promptTokens + completionTokens
    );
    result.tokenUsage = { promptTokens, completionTokens, totalTokens };
    return result;
  }

  // Ollama local API
  const baseUrl = (settings.ollamaBaseUrl.trim() || "http://localhost:11434").replace(
    /\/+$/,
    ""
  );
  const model = settings.model.trim() || "llama3.2";
  const messageObj: Record<string, unknown> = {
    role: "user",
    content: userPrompt,
  };
  if (input.screenshotBase64Jpeg) {
    messageObj.images = [input.screenshotBase64Jpeg];
  }

  const res = await corsSafeFetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: SYSTEM_INSTRUCTION },
        messageObj,
      ],
    }),
  });

  if (!res.ok) {
    const detail = await readApiErrorDetail(res);
    throw new Error(`Ollama HTTP ${res.status}: ${detail}`);
  }
  const data = await res.json();
  const rawText: string = data?.message?.content ?? "";
  const result = parseStructuredOutput(rawText, layerUsed);
  const promptTokens = Number(data?.prompt_eval_count ?? 0);
  const completionTokens = Number(data?.eval_count ?? 0);
  result.tokenUsage = {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
  };
  return result;
}

async function readApiErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return res.statusText || "Tidak ada detail error.";
    const parsed = JSON.parse(text) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === "string") return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
    if (parsed.message) return parsed.message;
    return text.slice(0, 180);
  } catch {
    return res.statusText || "Gagal membaca respons error.";
  }
}

export interface AiConnectionTestResult {
  ok: boolean;
  message: string;
  availableModels?: string[];
}

export async function testAiConnection(
  settings: AiSettings
): Promise<AiConnectionTestResult> {
  if (settings.provider !== "ollama" && !settings.apiKey.trim()) {
    return {
      ok: false,
      message: `Isi API Key ${settings.provider.toUpperCase()} terlebih dahulu sebelum menguji koneksi.`,
    };
  }

  if (settings.provider === "gemini") {
    const apiKey = settings.apiKey.trim();
    const model = (settings.model.trim() || "gemini-2.5-flash").replace(
      /^models\//i,
      ""
    );
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await corsSafeFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Balas singkat: OK" }] }],
        generationConfig: { maxOutputTokens: 8, temperature: 0 },
      }),
    });

    if (res.ok) {
      return {
        ok: true,
        message: `Koneksi Gemini berhasil memakai model "${model}".`,
      };
    }

    const detail = await readApiErrorDetail(res);
    let availableModels: string[] = [];
    try {
      const listRes = await corsSafeFetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
          apiKey
        )}`
      );
      if (listRes.ok) {
        const listData = (await listRes.json()) as {
          models?: Array<{
            name?: string;
            supportedGenerationMethods?: string[];
          }>;
        };
        availableModels = (listData.models ?? [])
          .filter((m) =>
            m.supportedGenerationMethods?.includes("generateContent")
          )
          .map((m) => (m.name ?? "").replace(/^models\//, ""))
          .filter((name) => name.includes("gemini"))
          .slice(0, 8);
      }
    } catch {
      // Ignore model listing failure and return primary error
    }

    return {
      ok: false,
      message: `Gemini HTTP ${res.status}: ${detail}`,
      availableModels,
    };
  }

  if (settings.provider === "openai") {
    const model = settings.model.trim() || "gpt-4o-mini";
    const res = await corsSafeFetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 8,
          messages: [{ role: "user", content: "Balas singkat: OK" }],
        }),
      }
    );

    if (res.ok) {
      return {
        ok: true,
        message: `Koneksi OpenAI berhasil memakai model "${model}".`,
      };
    }
    const detail = await readApiErrorDetail(res);
    return {
      ok: false,
      message: `OpenAI HTTP ${res.status}: ${detail}`,
    };
  }

  // Ollama local API
  const baseUrl = (
    settings.ollamaBaseUrl.trim() || "http://localhost:11434"
  ).replace(/\/+$/, "");
  const model = settings.model.trim() || "llama3.2";
  try {
    const tagsRes = await corsSafeFetch(`${baseUrl}/api/tags`);
    if (!tagsRes.ok) {
      const detail = await readApiErrorDetail(tagsRes);
      return {
        ok: false,
        message: `Ollama HTTP ${tagsRes.status}: ${detail}`,
      };
    }
    const tagsData = (await tagsRes.json()) as {
      models?: Array<{ name?: string }>;
    };
    const installed = (tagsData.models ?? [])
      .map((m) => m.name ?? "")
      .filter(Boolean);
    const hasModel = installed.some(
      (name) => name === model || name.startsWith(`${model}:`)
    );
    if (!hasModel) {
      return {
        ok: false,
        message: `Ollama aktif, tetapi model "${model}" belum terpasang.`,
        availableModels: installed.slice(0, 8),
      };
    }
    return {
      ok: true,
      message: `Koneksi Ollama lokal berhasil memakai model "${model}".`,
      availableModels: installed.slice(0, 8),
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Tidak dapat menjangkau Ollama.";
    return {
      ok: false,
      message: `Gagal terhubung ke Ollama (${baseUrl}): ${msg}`,
    };
  }
}
