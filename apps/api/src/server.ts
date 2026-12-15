import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";
import { createCache } from "./cache.js";
import { ModelProvider } from "./provider.js";

dotenv.config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });

const keys = (process.env.OPENAI_API_KEYS ?? "")
  .split(",")
  .map((key) => key.trim())
  .filter(Boolean);
const model = process.env.LLM_MODEL ?? "gpt-4o-mini";
const cache = createCache(process.env.REDIS_URL);
const app = buildApp({
  provider: new ModelProvider({
    keys,
    baseUrl: process.env.LLM_BASE_URL ?? "https://api.openai.com/v1/chat/completions",
    model,
  }),
  cache,
  model,
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS ?? 300),
  allowedOrigin: process.env.WEB_ORIGIN,
});

const port = Number(process.env.PORT ?? 3001);
await app.listen({ host: "0.0.0.0", port });
app.log.info({ port, liveKeysConfigured: keys.length > 0 }, "Lyftr API listening");

const shutdown = async () => {
  await app.close();
  await cache.close?.();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
