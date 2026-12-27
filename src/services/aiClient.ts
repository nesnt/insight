import type { AiClassificationResult } from "../types";
import type { AppSettings } from "../types/lensa";
import { corsSafeFetch } from "./tauriBridge";

export interface ContextRequestInput {
  sessionGoal: string;
  sessionDescription?: string;
  currentTask?: string;
  pendingTasks?: string[];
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

export async function evaluateWithAi(
  input: ContextRequestInput,
  settings: AppSettings
): Promise<AiClassificationResult> {
  const layerUsed: 2 | 3 = input.screenshotBase64Jpeg ? 3 : 2;

  const userPrompt = [
    `Target Sesi Kerja: "${input.sessionGoal}"`,
    input.sessionDescription?.trim()
      ? `Deskripsi Sesi: "${input.sessionDescription.trim()}"`
      : null,
    input.currentTask?.trim()
      ? `Tugas Sedang Dikerjakan: "${input.currentTask.trim()}"`
      : null,
    input.pendingTasks && input.pendingTasks.length > 0
      ? `Daftar Tugas Belum Selesai: ${input.pendingTasks
          .slice(0, 5)
          .map((t) => `"${t}"`)
          .join(", ")}`
      : null,
    `Aplikasi Aktif: "${input.appName}"`,
    `Judul Jendela: "${input.windowTitle}"`,
    input.recentHistory.length > 0
      ? `Riwayat Jendela Terakhir: ${input.recentHistory.slice(0, 4).join(" -> ")}`
      : "Riwayat Jendela Terakhir: (baru memulai sesi)",
    input.screenshotBase64Jpeg
      ? "Gambar terlampir adalah tangkapan layar saat ini (Layer 3). Tentukan status akhir dengan needs_screenshot: false."
      : "Evaluasi dari teks judul terlebih dahulu (Layer 2). Set needs_screenshot: true hanya jika judul terlalu kabur.",
  ]
    .filter(Boolean)
    .join("\n");

  if (settings.aiProvider === "gemini") {
    const model = (settings.aiModel.trim() || "gemini-flash-lite-latest").replace(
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

  if (settings.aiProvider === "openai") {
    const model = settings.aiModel.trim() || "gpt-4o-mini";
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
      const detail = await readApiErrorDetail(res);
      throw new Error(`OpenAI API HTTP ${res.status}: ${detail}`);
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
  const baseUrl = (settings.ollamaEndpoint.trim() || "http://localhost:11434").replace(
    /\/+$/,
    ""
  );
  const model = settings.aiModel.trim() || "llama3.2:3b";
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
  detail?: string;
  availableModels?: string[];
}

export async function testAiConnection(
  settings: AppSettings
): Promise<AiConnectionTestResult> {
  const startedAt = performance.now();

  if (settings.aiProvider === "ollama") {
    const baseUrl = settings.ollamaEndpoint.trim();
    if (!baseUrl || !/^https?:\/\/.+/.test(baseUrl)) {
      return {
        ok: false,
        message: "Gagal terhubung ke Ollama Lokal",
        detail: `Endpoint tidak valid ("${baseUrl || "kosong"}"). Gunakan format URL lokal seperti http://localhost:11434.`,
      };
    }

    const cleanUrl = baseUrl.replace(/\/+$/, "");
    const model = settings.aiModel.trim() || "llama3.2:3b";
    try {
      const tagsRes = await corsSafeFetch(`${cleanUrl}/api/tags`);
      const elapsed = Math.max(1, Math.round(performance.now() - startedAt));
      if (!tagsRes.ok) {
        const detail = await readApiErrorDetail(tagsRes);
        return {
          ok: false,
          message: `Ollama HTTP ${tagsRes.status}`,
          detail,
        };
      }
      const tagsData = (await tagsRes.json()) as {
        models?: Array<{ name?: string }>;
      };
      const installed = (tagsData.models ?? [])
        .map((m) => m.name ?? "")
        .filter(Boolean);
      const baseModelName = model.split(":")[0];
      const hasModel = installed.some(
        (name) =>
          name === model ||
          name.startsWith(`${model}:`) ||
          name === baseModelName ||
          name.startsWith(`${baseModelName}:`)
      );
      if (!hasModel) {
        return {
          ok: false,
          message: `Ollama aktif, tetapi model "${model}" belum terpasang.`,
          detail: `GET ${cleanUrl}/api/tags · ${elapsed} ms`,
          availableModels: installed.slice(0, 8),
        };
      }
      return {
        ok: true,
        message: `Ollama Lokal siap (${model})`,
        detail: `GET ${cleanUrl}/api/tags · HTTP 200 OK · ${elapsed} ms (100% offline)`,
        availableModels: installed.slice(0, 8),
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Tidak dapat menjangkau Ollama.";
      return {
        ok: false,
        message: `Gagal terhubung ke Ollama (${cleanUrl})`,
        detail: msg,
      };
    }
  }

  if (settings.useLocalHeuristicFallback && !settings.apiKey.trim()) {
    return {
      ok: true,
      message: `Mode Heuristik Kata Kunci Lokal aktif (${settings.aiProvider.toUpperCase()} siap sebagai opsi)`,
      detail: `Evaluasi Layer 2 berjalan 100% lokal (0 token, ~4 ms). Masukkan API Key & nonaktifkan mode heuristik lokal untuk memakai ${settings.aiModel}.`,
    };
  }

  if (!settings.apiKey.trim()) {
    return {
      ok: false,
      message: `Isi API Key ${settings.aiProvider.toUpperCase()} terlebih dahulu`,
      detail: "Masukkan API Key pada kolom di atas, atau aktifkan Mode Heuristik Kata Kunci Lokal untuk berjalan tanpa API Key.",
    };
  }

  if (settings.aiProvider === "gemini") {
    const apiKey = settings.apiKey.trim();
    const model = (settings.aiModel.trim() || "gemini-flash-lite-latest").replace(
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
    const elapsed = Math.max(1, Math.round(performance.now() - startedAt));

    if (res.ok) {
      return {
        ok: true,
        message: `Koneksi Google Gemini terverifikasi (${model})`,
        detail: `JSON Structured Output aktif · ${elapsed} ms${
          settings.useLocalHeuristicFallback
            ? " · Catatan: Matikan Mode Heuristik Lokal agar model AI dipakai saat evaluasi"
            : ""
        }`,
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
      // Ignore model listing failure
    }

    return {
      ok: false,
      message: `Gemini HTTP ${res.status}`,
      detail,
      availableModels,
    };
  }

  // OpenAI
  const model = settings.aiModel.trim() || "gpt-4o-mini";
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
  const elapsed = Math.max(1, Math.round(performance.now() - startedAt));

  if (res.ok) {
    return {
      ok: true,
      message: `Koneksi OpenAI terverifikasi (${model})`,
      detail: `JSON Structured Output aktif · ${elapsed} ms${
        settings.useLocalHeuristicFallback
          ? " · Catatan: Matikan Mode Heuristik Lokal agar model AI dipakai saat evaluasi"
          : ""
      }`,
    };
  }
  const detail = await readApiErrorDetail(res);
  return {
    ok: false,
    message: `OpenAI HTTP ${res.status}`,
    detail,
  };
}
