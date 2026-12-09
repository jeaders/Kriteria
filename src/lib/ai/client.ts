import { fetchWithTimeout } from "@/lib/sources/http";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AICompletionResult {
  content: string;
  provider: "pollinations";
  model: string;
}

interface ProviderConfig {
  provider: AICompletionResult["provider"];
  url: string;
  model: string;
  apiKey?: string;
  extraHeaders?: Record<string, string>;
  supportsJsonMode: boolean;
}

export function getConfiguredProviders(): ProviderConfig[] {
  // Unico provider AI esterno: Pollinations (gratuito senza chiave).
  // Se la rete o il servizio non rispondono, il motore analitico
  // deterministico locale garantisce comunque un'analisi completa.
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim() || undefined;
  return [
    {
      provider: "pollinations",
      url: apiKey
        ? "https://gen.pollinations.ai/v1/chat/completions"
        : "https://text.pollinations.ai/openai",
      model: process.env.POLLINATIONS_MODEL?.trim() || "openai-fast",
      apiKey,
      supportsJsonMode: Boolean(apiKey),
    },
  ];
}

export async function generateAICompletion(
  messages: ChatMessage[],
  options: {
    jsonMode?: boolean;
    temperature?: number;
    maxTokens?: number;
    timeoutMs?: number;
  } = {}
): Promise<AICompletionResult | null> {
  const { jsonMode = false, temperature = 0.25, maxTokens = 3200, timeoutMs = 42000 } = options;
  const providers = getConfiguredProviders();

  for (const cfg of providers) {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(cfg.extraHeaders ?? {}),
      };
      if (cfg.apiKey) {
        headers.Authorization = `Bearer ${cfg.apiKey}`;
      }

      const body: Record<string, unknown> = {
        model: cfg.model,
        messages,
        temperature,
      };

      body.max_tokens = cfg.provider === "pollinations" && !cfg.apiKey ? Math.min(maxTokens, 3000) : maxTokens;

      if (jsonMode && cfg.supportsJsonMode) {
        body.response_format = { type: "json_object" };
      }

      const res = await fetchWithTimeout(cfg.url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        timeoutMs,
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        console.warn(`[Kriteria AI] ${cfg.provider} HTTP ${res.status}: ${errText.slice(0, 160)}`);
        continue;
      }

      const data = (await res.json()) as {
        model?: string;
        choices?: Array<{
          message?: {
            content?: string;
          };
        }>;
      };

      const content = data?.choices?.[0]?.message?.content?.trim();
      if (content && content.length > 2) {
        return {
          content,
          provider: cfg.provider,
          model: data.model || cfg.model,
        };
      }
    } catch (err) {
      console.warn(
        `[Kriteria AI] ${cfg.provider} error:`,
        err instanceof Error ? err.message : "unknown"
      );
    }
  }

  return null;
}

/**
 * Chiude stringhe/array/oggetti rimasti aperti da una risposta AI troncata.
 */
function closeOpenStructures(body: string): string | null {
  let out = "";
  const stack: string[] = [];
  let inString = false;
  let escaped = false;

  for (const ch of body) {
    out += ch;
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") {
      const open = stack.pop();
      if ((ch === "}" && open !== "{") || (ch === "]" && open !== "[")) return null;
    }
  }

  if (inString) {
    if (escaped) out = out.slice(0, -1);
    out += '"';
  }

  // Rimuove virgole/separatori pendenti prima di chiudere le strutture
  out = out.replace(/[,\s]+$/, "");

  for (let i = stack.length - 1; i >= 0; i--) {
    out += stack[i] === "{" ? "}" : "]";
  }
  return out;
}

/** Posizione dell'ultima virgola fuori dalle stringhe (punto di taglio sicuro). */
function lastMemberCut(body: string): number {
  let inString = false;
  let escaped = false;
  let last = -1;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === ",") last = i;
  }
  return last;
}

export function extractJsonObject<T>(raw: string): T | null {
  if (!raw) return null;
  let cleaned = raw.trim();

  // Strip markdown code fences if present
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(slice) as T;
      } catch {
        // JSON troncato: prova a ripararlo mantenendo i campi completi
      }
    }

    if (firstBrace === -1) return null;
    let body = cleaned.slice(firstBrace);
    for (let attempt = 0; attempt < 60 && body.length > 2; attempt++) {
      const closed = closeOpenStructures(body);
      if (closed) {
        try {
          return JSON.parse(closed) as T;
        } catch {
          // taglia l'ultimo campo incompleto e riprova
        }
      }
      const cut = lastMemberCut(body);
      if (cut <= 0) return null;
      body = body.slice(0, cut);
    }

    return null;
  }
}

export function getActiveAIInfo(): {
  provider: string;
  model: string;
  isFreeKeyless: boolean;
} {
  const first = getConfiguredProviders()[0];
  return {
    provider: first.provider,
    model: first.model,
    isFreeKeyless: !first.apiKey,
  };
}
