import { z } from "zod";

export type TavilyResult = {
  title: string;
  url: string;
  content: string;
  score?: number;
};

export const tavilySearchInputSchema = z.object({
  query: z.string().trim().min(1).max(500),
  maxResults: z.number().int().min(1).max(10).default(5),
});

export async function tavilySearch(input: unknown): Promise<{ enabled: boolean; results: TavilyResult[] }> {
  const { query, maxResults } = tavilySearchInputSchema.parse(input);
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    return { enabled: false, results: [] };
  }

  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: apiKey, query, max_results: maxResults }),
  });

  if (!response.ok) {
    throw new Error("Web search failed");
  }

  const payload = (await response.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string; score?: number }>;
  };

  return {
    enabled: true,
    results: (payload.results ?? []).map((result) => ({
      title: result.title ?? "Untitled",
      url: result.url ?? "",
      content: result.content ?? "",
      score: result.score,
    })),
  };
}
