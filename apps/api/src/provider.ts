export interface ProviderResult {
  answer: string;
  attempts: number;
  mode: "live" | "demo";
}

interface KeyState {
  key: string;
  cooldownUntil: number;
}

class FatalProviderError extends Error {}

export interface ProviderOptions {
  keys: string[];
  baseUrl: string;
  model: string;
  fetcher?: typeof fetch;
  now?: () => number;
}

const DEMO_NOTICE =
  "Demo mode: configure OPENAI_API_KEYS to connect a live model. This prototype keeps the conversation in your browser and does not send it to an AI provider without a key.";

export class ModelProvider {
  private readonly keys: KeyState[];
  private cursor = 0;
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly options: ProviderOptions) {
    this.keys = options.keys.map((key) => ({ key, cooldownUntil: 0 }));
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? Date.now;
  }

  async answer(message: string): Promise<ProviderResult> {
    if (this.keys.length === 0) {
      return { answer: `${DEMO_NOTICE}\n\nYou asked: “${message}”`, attempts: 0, mode: "demo" };
    }

    let lastError: Error | undefined;
    let attempts = 0;
    const tried = new Set<number>();

    while (tried.size < this.keys.length) {
      const index = this.nextAvailableIndex(tried);
      if (index === -1) break;
      tried.add(index);
      const state = this.keys[index]!;
      attempts += 1;

      try {
        const response = await this.fetcher(this.options.baseUrl, {
          method: "POST",
          headers: {
            authorization: `Bearer ${state.key}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: this.options.model,
            messages: [
              { role: "system", content: "You are Lyftr, a concise and helpful assistant. Be clear about uncertainty." },
              { role: "user", content: message },
            ],
            temperature: 0.4,
          }),
          signal: AbortSignal.timeout(20_000),
        });

        if (!response.ok) {
          if (response.status === 401 || response.status === 403) state.cooldownUntil = this.now() + 300_000;
          else if (response.status === 429) state.cooldownUntil = this.now() + 30_000;
          else if (response.status >= 500 || response.status === 408) state.cooldownUntil = this.now() + 5_000;
          lastError = new Error(`Model provider returned HTTP ${response.status}`);
          if (response.status !== 401 && response.status !== 403 && response.status !== 408 && response.status !== 409 && response.status !== 429 && response.status < 500) {
            throw new FatalProviderError(lastError.message);
          }
          continue;
        }

        const payload: unknown = await response.json();
        const answer = readAssistantText(payload);
        return { answer, attempts, mode: "live" };
      } catch (error) {
        if (error instanceof FatalProviderError) throw error;
        state.cooldownUntil = this.now() + 5_000;
        lastError = error instanceof Error ? error : new Error("Provider request failed");
      }
    }

    throw new Error(`All configured model keys failed or are cooling down. ${lastError?.message ?? "Try again shortly."}`);
  }

  private nextAvailableIndex(tried: Set<number>): number {
    for (let offset = 0; offset < this.keys.length; offset += 1) {
      const index = (this.cursor + offset) % this.keys.length;
      if (!tried.has(index) && this.keys[index]!.cooldownUntil <= this.now()) {
        this.cursor = (index + 1) % this.keys.length;
        return index;
      }
    }
    return -1;
  }
}

function readAssistantText(payload: unknown): string {
  if (typeof payload !== "object" || payload === null || !("choices" in payload)) {
    throw new Error("Model provider returned an unexpected response");
  }
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim().length === 0) {
    throw new Error("Model provider returned an empty answer");
  }
  return content.trim();
}

export { DEMO_NOTICE };
