import { createHash } from "node:crypto";
import { Redis } from "ioredis";

export interface ResponseCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  close?(): Promise<void>;
}

export class MemoryCache implements ResponseCache {
  private readonly values = new Map<string, { value: string; expiresAt: number }>();

  async get(key: string): Promise<string | null> {
    const entry = this.values.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.values.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.values.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1_000 });
  }
}

export class RedisCache implements ResponseCache {
  constructor(private readonly client: Redis) {}

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.client.set(key, value, "EX", ttlSeconds);
  }

  async close(): Promise<void> {
    await this.client.quit();
  }
}

export function createCacheKey(model: string, message: string): string {
  const digest = createHash("sha256")
    // Match the exact prompt sent to the model: case and internal whitespace can
    // change meaning (especially in code or identifiers), so only trim the edges.
    .update(JSON.stringify({ model, message: message.trim() }))
    .digest("hex");
  return `lyftr:chat:${digest}`;
}

export function createCache(redisUrl?: string): ResponseCache {
  if (!redisUrl) return new MemoryCache();
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: () => null,
  });
  client.on("error", () => undefined);
  return new RedisCache(client);
}
