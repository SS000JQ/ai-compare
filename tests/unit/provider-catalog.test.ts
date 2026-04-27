import { describe, expect, it } from "vitest";
import { getProvider, providerCatalog } from "@/lib/providers/catalog";

describe("provider catalog", () => {
  it("contains required providers", () => {
    const ids = providerCatalog.map((provider) => provider.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "openai",
        "anthropic",
        "google",
        "deepseek",
        "moonshot",
        "minimax",
        "zhipu",
        "dashscope",
        "custom-openai",
      ]),
    );
  });

  it("marks custom OpenAI-compatible provider as requiring base URL", () => {
    expect(getProvider("custom-openai")).toMatchObject({
      kind: "openai-compatible",
      requiresBaseUrlOverride: true,
    });
  });
});
