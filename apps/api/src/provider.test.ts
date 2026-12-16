import { describe, expect, it, vi } from "vitest";
import { createCacheKey, MemoryCache } from "./cache.js";
import { ModelProvider } from "./provider.js";

describe("ModelProvider", () => {
  it("uses the next key when the first one is rate limited", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "Hello from the backup." } }] }));
    const provider = new ModelProvider({ keys: ["first", "second"], baseUrl: "https://example.test", model: "test", fetcher });

    await expect(provider.answer("hello")).resolves.toMatchObject({
      answer: "Hello from the backup.",
      attempts: 2,
      mode: "live",
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]?.[1]?.headers).toMatchObject({ authorization: "Bearer second" });
  });

  it("does not waste backup keys on a non-retryable request error", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("bad model", { status: 400 }));
    const provider = new ModelProvider({ keys: ["first", "second"], baseUrl: "https://example.test", model: "bad-model", fetcher });

    await expect(provider.answer("hello")).rejects.toThrow("HTTP 400");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("clearly labels no-key responses as demo mode", async () => {
    const provider = new ModelProvider({ keys: [], baseUrl: "unused", model: "test" });
    const result = await provider.answer("hello");
    expect(result.mode).toBe("demo");
    expect(result.answer).toContain("Demo mode");
    expect(result.answer).toContain("You asked: “hello”");
  });
});

describe("response cache", () => {
  it("trims outer whitespace without colliding distinct prompt content", () => {
    expect(createCacheKey("model", "  Hello   world ")).toBe(createCacheKey("model", "Hello   world"));
    expect(createCacheKey("model", "Hello   world")).not.toBe(createCacheKey("model", "Hello world"));
    expect(createCacheKey("model", "Hello world")).not.toBe(createCacheKey("model", "hello world"));
    expect(createCacheKey("model-a", "hello world")).not.toBe(createCacheKey("model-b", "hello world"));
  });

  it("expires in-memory entries", async () => {
    const cache = new MemoryCache();
    await cache.set("key", "answer", 0);
    expect(await cache.get("key")).toBeNull();
  });
});
