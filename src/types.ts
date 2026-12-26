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

export interface AiClassificationResult {
  status: "focused" | "distracted" | "ambiguous";
  confidence: number;
  needs_screenshot: boolean;
  reason: string;
  assistant_reply: string;
  layerUsed: 2 | 3;
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}
