import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import type { ModelProvider } from "./provider.js";

describe("chat API", () => {
  const apps: Array<ReturnType<typeof buildApp>> = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("validates message input before calling the model", async () => {
    const answer = vi.fn();
    const app = buildApp({
      provider: { answer } as unknown as ModelProvider,
      cache: { get: vi.fn().mockResolvedValue(null), set: vi.fn() },
      model: "test-model",
      cacheTtlSeconds: 60,
    });
    apps.push(app);

    const response = await app.inject({ method: "POST", url: "/api/chat", payload: { message: "   " } });
    expect(response.statusCode).toBe(400);
    expect(answer).not.toHaveBeenCalled();
  }, 20_000);

  it("serves cached answers without another model call", async () => {
    const answer = vi.fn();
    const app = buildApp({
      provider: { answer } as unknown as ModelProvider,
      cache: { get: vi.fn().mockResolvedValue("Previously generated answer"), set: vi.fn() },
      model: "test-model",
      cacheTtlSeconds: 60,
    });
    apps.push(app);

    const response = await app.inject({ method: "POST", url: "/api/chat", payload: { message: "hello" } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ answer: "Previously generated answer", cached: true });
    expect(answer).not.toHaveBeenCalled();
  });

  it("continues with the provider when the cache is unavailable", async () => {
    const answer = vi.fn().mockResolvedValue({ answer: "Fresh answer", attempts: 1, mode: "live" });
    const app = buildApp({
      provider: { answer } as unknown as ModelProvider,
      cache: { get: vi.fn().mockRejectedValue(new Error("Redis down")), set: vi.fn() },
      model: "test-model",
      cacheTtlSeconds: 60,
    });
    apps.push(app);

    const response = await app.inject({ method: "POST", url: "/api/chat", payload: { message: "hello" } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ answer: "Fresh answer", cached: false });
    expect(answer).toHaveBeenCalledWith("hello");
  });
});
