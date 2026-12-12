/**
 * Cliente mínimo de OpenRouter (API compatible con OpenAI).
 * La clave sale de OPENROUTER_API_KEY y solo se usa en el servidor.
 */

const BASE = "https://openrouter.ai/api/v1";

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

export type ToolDef = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type ModelInfo = {
  id: string;
  name: string;
  contextLength: number | null;
  // Euros no: OpenRouter da dólares por token; aquí, dólares por millón de tokens
  promptPerMillion: number | null;
  completionPerMillion: number | null;
};

/** Clave sin espacios ni comillas (según cómo se cargue el .env pueden llegar las comillas). */
function apiKey() {
  return (process.env.OPENROUTER_API_KEY ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
}

export function hasApiKey() {
  return Boolean(apiKey());
}

function headers() {
  return {
    Authorization: `Bearer ${apiKey()}`,
    "Content-Type": "application/json",
    "X-Title": "Gestion de taller",
  };
}

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export async function chatCompletion(opts: {
  model: string;
  messages: ChatMessage[];
  tools?: ToolDef[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<{ message: { content: string | null; tool_calls?: ToolCall[] }; usage?: { prompt_tokens?: number; completion_tokens?: number } }> {
  if (!hasApiKey()) throw new OpenRouterError("Falta OPENROUTER_API_KEY en el archivo .env");
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(),
    signal: opts.signal ?? AbortSignal.timeout(60_000),
    body: JSON.stringify({
      model: opts.model,
      messages: opts.messages,
      temperature: opts.temperature,
      // Sin límite, OpenRouter reserva el máximo del modelo y puede pedir más saldo del necesario
      max_tokens: opts.maxTokens ?? 1200,
      ...(opts.tools?.length ? { tools: opts.tools, tool_choice: "auto" } : {}),
    }),
  });
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new OpenRouterError(`Respuesta no válida de OpenRouter (${res.status})`, res.status);
  }
  const data = json as {
    error?: { message?: string; code?: number };
    choices?: { message?: { content: string | null; tool_calls?: ToolCall[] } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  if (!res.ok || data.error) {
    const msg = data.error?.message ?? `Error ${res.status}`;
    if (res.status === 401) throw new OpenRouterError(
        `OpenRouter rechazó la clave (401): ${msg}. Revisa OPENROUTER_API_KEY en el archivo .env.`,
        401,
      );
    if (res.status === 402) throw new OpenRouterError(`No queda saldo en OpenRouter (402): ${msg}`, 402);
    throw new OpenRouterError(`OpenRouter: ${msg}`, res.status);
  }
  const message = data.choices?.[0]?.message;
  if (!message) throw new OpenRouterError("OpenRouter no devolvió respuesta");
  return { message, usage: data.usage };
}

type Cache = { at: number; models: ModelInfo[] };
const g = globalThis as typeof globalThis & { __tallerModels?: Cache };

/** Modelos de OpenRouter que admiten herramientas. Se guardan una hora en memoria. */
export async function listModels(force = false): Promise<ModelInfo[]> {
  if (!force && g.__tallerModels && Date.now() - g.__tallerModels.at < 3_600_000) return g.__tallerModels.models;
  const res = await fetch(`${BASE}/models?supported_parameters=tools`, {
    headers: hasApiKey() ? headers() : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new OpenRouterError(`No se pudo cargar la lista de modelos (${res.status})`, res.status);
  const data = (await res.json()) as {
    data: {
      id: string;
      name?: string;
      context_length?: number;
      pricing?: { prompt?: string; completion?: string };
      supported_parameters?: string[];
    }[];
  };
  const perMillion = (v?: string) => (v === undefined || Number.isNaN(Number(v)) ? null : Number(v) * 1_000_000);
  const models = data.data
    .filter((m) => !m.supported_parameters || m.supported_parameters.includes("tools"))
    .map((m) => ({
      id: m.id,
      name: m.name ?? m.id,
      contextLength: m.context_length ?? null,
      promptPerMillion: perMillion(m.pricing?.prompt),
      completionPerMillion: perMillion(m.pricing?.completion),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  g.__tallerModels = { at: Date.now(), models };
  return models;
}

/** Modelo recomendado: el Gemini Flash más reciente (sin «lite» ni versiones de prueba). */
export function recommendedModel(models: ModelInfo[]): string | null {
  const flash = models
    .map((m) => ({ id: m.id, v: /^google\/gemini-(\d+(?:\.\d+)?)-flash$/.exec(m.id)?.[1] }))
    .filter((m): m is { id: string; v: string } => Boolean(m.v))
    .sort((a, b) => Number(b.v) - Number(a.v));
  return flash[0]?.id ?? models.find((m) => m.id.startsWith("google/gemini") && m.id.includes("flash"))?.id ?? null;
}
