import Fastify from "fastify";
import cors from "@fastify/cors";
import { z } from "zod";
import { createCacheKey, type ResponseCache } from "./cache.js";
import { ModelProvider } from "./provider.js";

const chatInput = z.object({ message: z.string().trim().min(1).max(4_000) });

export interface AppDependencies {
  provider: ModelProvider;
  cache: ResponseCache;
  model: string;
  cacheTtlSeconds: number;
  allowedOrigin?: string;
}

export function buildApp(dependencies: AppDependencies) {
  const app = Fastify({ logger: process.env.NODE_ENV !== "test", bodyLimit: 16 * 1024 });
  void app.register(cors, {
    origin: dependencies.allowedOrigin ? [dependencies.allowedOrigin] : true,
  });

  app.get("/healthz", async () => ({ status: "ok" }));

  app.post("/api/chat", async (request, reply) => {
    const parsed = chatInput.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Message must be between 1 and 4000 characters." });
    }

    const { message } = parsed.data;
    const cacheKey = createCacheKey(dependencies.model, message);
    try {
      const cached = await dependencies.cache.get(cacheKey);
      if (cached !== null) return { answer: cached, cached: true, attempts: 0, mode: "live" as const };
    } catch (error) {
      request.log.warn({ err: error }, "Response cache read failed; continuing without cache");
    }

    try {
      const result = await dependencies.provider.answer(message);
      if (result.mode === "live") {
        try {
          await dependencies.cache.set(cacheKey, result.answer, dependencies.cacheTtlSeconds);
        } catch (error) {
          request.log.warn({ err: error }, "Response cache write failed; returning model answer");
        }
      }
      return { ...result, cached: false };
    } catch (error) {
      request.log.error({ err: error }, "Chat provider request failed");
      return reply.code(503).send({ error: "The AI provider is temporarily unavailable. Please retry shortly." });
    }
  });

  return app;
}
