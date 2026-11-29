export interface ChatMessage {
  role: string;
  content: string;
  attachment?: { mimeType: string; data: string };
}

export interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

export interface GeminiPayload {
  systemInstruction?: { parts: GeminiPart[] };
  contents: { role: string; parts: GeminiPart[] }[];
  generationConfig: {
    temperature: number;
    maxOutputTokens: number;
    responseMimeType: string;
  };
}

/**
 * Traduit une conversation (system + user) au format attendu par l'API Gemini.
 * Gemini refuse un message "system" dans `contents` : il va dans `systemInstruction`.
 */
export function buildGeminiPayload(
  messages: ChatMessage[],
  options: { maxOutputTokens?: number; temperature?: number } = {},
): GeminiPayload {
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n")
    .trim();
  const contents = messages
    .filter((message) => message.role !== "system")
    .map((message) => {
      const parts: GeminiPart[] = [{ text: message.content }];
      if (message.attachment) parts.push({ inlineData: message.attachment });
      return {
        role: message.role === "assistant" ? "model" : "user",
        parts,
      };
    });

  const payload: GeminiPayload = {
    contents: contents.length ? contents : [{ role: "user", parts: [{ text: "Remplis le formulaire." }] }],
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      maxOutputTokens: options.maxOutputTokens ?? 4096,
      responseMimeType: "application/json",
    },
  };
  if (system) payload.systemInstruction = { parts: [{ text: system }] };
  return payload;
}

/** Extrait le texte de la première réponse Gemini, même partielle ou bloquée. */
export function extractGeminiText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || !candidates.length) return "";
  const first = candidates[0] as { content?: { parts?: unknown } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((part) => (part && typeof part === "object" ? String((part as { text?: unknown }).text ?? "") : ""))
    .join("")
    .trim();
}

/**
 * Distingue une panne temporaire (modèle surchargé, quota/minute) d'une erreur définitive
 * (clé invalide, modèle inconnu). Seules les pannes temporaires justifient un nouvel essai.
 */
export function classifyGeminiFailure(status: number): "unavailable" | "fatal" {
  if (status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return "unavailable";
  }
  return "fatal";
}

/** Le quota « 0 » du plan gratuit renvoie un 429 définitif : inutile de réessayer pendant des heures. */
export function isDailyQuotaExceeded(status: number, body: string): boolean {
  if (status !== 429) return false;
  return /limit:\s*0\b|per day limit exceeded|FreeTier/i.test(body);
}
