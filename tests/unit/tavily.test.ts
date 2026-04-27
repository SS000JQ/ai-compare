import { afterEach, describe, expect, it, vi } from "vitest";
import { tavilySearch } from "@/lib/tools/tavily";

describe("tavilySearch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("degrades gracefully when the API key is absent", async () => {
    delete process.env.TAVILY_API_KEY;
    await expect(tavilySearch({ query: "test", maxResults: 3 })).resolves.toEqual({
      enabled: false,
      results: [],
    });
  });

  it("validates the search query", async () => {
    await expect(tavilySearch({ query: "", maxResults: 3 })).rejects.toThrow();
  });

  it("normalizes Tavily API results without leaking the key", async () => {
    process.env.TAVILY_API_KEY = "tvly-secret";
    const fetchMock = vi.fn(async () =>
      Response.json({
        results: [{ title: "Result", url: "https://example.com", content: "Snippet", score: 0.7 }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(tavilySearch({ query: "news", maxResults: 1 })).resolves.toEqual({
      enabled: true,
      results: [{ title: "Result", url: "https://example.com", content: "Snippet", score: 0.7 }],
    });
    expect(JSON.stringify(await tavilySearch({ query: "news", maxResults: 1 }))).not.toContain("tvly-secret");
  });

  it("throws a generic error on failed Tavily responses", async () => {
    process.env.TAVILY_API_KEY = "tvly-secret";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    await expect(tavilySearch({ query: "news", maxResults: 1 })).rejects.toThrow(/Web search failed/);
  });
});
