export type GroqModelTier = "production" | "reasoning" | "fast";

export type GroqModelInfo = {
  id: string;
  label: string;
  shortLabel: string;
  tier: GroqModelTier;
  contextWindow: string;
  maxOutput: string;
  supportsReasoning: boolean;
  reasoningFamily: "gpt-oss" | "qwen3" | "none";
  notes: string;
};

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
export const FAST_GROQ_MODEL = "openai/gpt-oss-20b";

/**
 * Curated active GroqCloud chat/text models (verified against console.groq.com/docs/models).
 * Decommissioned models (mixtral-8x7b-32768, gemma2-9b-it, llama-4-scout, qwen3-32b,
 * qwen3.6-27b, kimi-k2-instruct-0905, groq/compound) are migrated automatically below.
 */
export const GROQ_CHAT_MODELS: GroqModelInfo[] = [
  {
    id: "openai/gpt-oss-20b",
    label: "OpenAI GPT-OSS 20B (Recommended · Fast Reasoning)",
    shortLabel: "GPT-OSS 20B (Fast)",
    tier: "production",
    contextWindow: "131K",
    maxOutput: "65K",
    supportsReasoning: true,
    reasoningFamily: "gpt-oss",
    notes: "Low-latency production reasoning model ideal for snappy Q&A, filter parsing, and staying comfortably under Groq rate limits.",
  },
  {
    id: "openai/gpt-oss-120b",
    label: "OpenAI GPT-OSS 120B (Flagship Reasoning)",
    shortLabel: "GPT-OSS 120B (Quality)",
    tier: "production",
    contextWindow: "131K",
    maxOutput: "65K",
    supportsReasoning: true,
    reasoningFamily: "gpt-oss",
    notes: "Production flagship reasoning model for deep natural-history analysis (uses more tokens per minute).",
  },
  {
    id: "qwen/qwen3.8-27b",
    label: "Qwen 3.8 27B (Scientific & Structured Reasoning)",
    shortLabel: "Qwen 3.8 27B",
    tier: "reasoning",
    contextWindow: "131K",
    maxOutput: "40K",
    supportsReasoning: true,
    reasoningFamily: "qwen3",
    notes: "Active Qwen 3.8 successor to qwen3-32b/qwen3.6-27b with strong taxonomy & JSON precision.",
  },
];

const DEPRECATED_GROQ_MODEL_MIGRATIONS: Record<string, string> = {
  "mixtral-8x7b-32768": "openai/gpt-oss-120b",
  "gemma2-9b-it": "openai/gpt-oss-20b",
  "gemma-7b-it": "openai/gpt-oss-20b",
  "llama3-70b-8192": "openai/gpt-oss-120b",
  "llama3-8b-8192": "openai/gpt-oss-20b",
  "llama-3.1-70b-versatile": "openai/gpt-oss-120b",
  "llama-3.3-70b-versatile": "openai/gpt-oss-120b",
  "llama-3.1-8b-instant": "openai/gpt-oss-20b",
  "llama-3.2-90b-vision-preview": "openai/gpt-oss-120b",
  "meta-llama/llama-4-scout-17b-16e-instruct": "openai/gpt-oss-120b",
  "meta-llama/llama-4-maverick-17b-128e-instruct": "openai/gpt-oss-120b",
  "moonshotai/kimi-k2-instruct": "openai/gpt-oss-120b",
  "moonshotai/kimi-k2-instruct-0905": "openai/gpt-oss-120b",
  "groq/compound": "openai/gpt-oss-120b",
  "groq/compound-mini": "openai/gpt-oss-20b",
  "qwen/qwen3-32b": "qwen/qwen3.8-27b",
  "qwen/qwen3.6-27b": "qwen/qwen3.8-27b",
  "qwen-qwq-32b": "qwen/qwen3.8-27b",
  "deepseek-r1-distill-llama-70b": "openai/gpt-oss-120b",
};

/**
 * Normalizes stored or user-supplied Groq model IDs:
 * - Falls back to DEFAULT_GROQ_MODEL when empty.
 * - Transparently upgrades retired/decommissioned model IDs so requests never fail with HTTP 400/404.
 * - Preserves valid active or custom live-fetched Groq model IDs untouched.
 */
export function normalizeGroqModel(model: string | undefined | null): string {
  const trimmed = (model ?? "").trim();
  if (!trimmed) return DEFAULT_GROQ_MODEL;
  return DEPRECATED_GROQ_MODEL_MIGRATIONS[trimmed] ?? trimmed;
}

export function getGroqModelInfo(modelId: string | undefined | null): GroqModelInfo | undefined {
  const normalized = normalizeGroqModel(modelId);
  return GROQ_CHAT_MODELS.find((m) => m.id === normalized);
}

/**
 * Filter live `/openai/v1/models` responses to chat/text models (excluding audio/TTS/guard models).
 */
export function isChatCompletionModelId(id: string): boolean {
  const lower = id.toLowerCase();
  if (
    lower.includes("whisper") ||
    lower.includes("orpheus") ||
    lower.includes("prompt-guard") ||
    lower.includes("llama-guard") ||
    lower.includes("tts") ||
    lower.includes("safeguard")
  ) {
    return false;
  }
  return Boolean(id.trim());
}
