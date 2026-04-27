import { beforeEach, describe, expect, it, vi } from "vitest";

const providerMocks = vi.hoisted(() => ({
  createOpenAI: vi.fn((settings: unknown) => (modelId: string) => ({ provider: "openai", modelId, settings })),
  createAnthropic: vi.fn((settings: unknown) => (modelId: string) => ({ provider: "anthropic", modelId, settings })),
  createGoogleGenerativeAI: vi.fn((settings: unknown) => (modelId: string) => ({
    provider: "google",
    modelId,
    settings,
  })),
  createDeepSeek: vi.fn((settings: unknown) => (modelId: string) => ({ provider: "deepseek", modelId, settings })),
  getDecryptedApiKey: vi.fn(),
}));

vi.mock("@ai-sdk/openai", () => ({ createOpenAI: providerMocks.createOpenAI }));
vi.mock("@ai-sdk/anthropic", () => ({ createAnthropic: providerMocks.createAnthropic }));
vi.mock("@ai-sdk/google", () => ({ createGoogleGenerativeAI: providerMocks.createGoogleGenerativeAI }));
vi.mock("@ai-sdk/deepseek", () => ({ createDeepSeek: providerMocks.createDeepSeek }));
vi.mock("@/lib/keys", () => ({ getDecryptedApiKey: providerMocks.getDecryptedApiKey }));

describe("resolveModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    providerMocks.getDecryptedApiKey.mockResolvedValue({
      providerId: "openai",
      plaintext: "sk",
      baseUrlOverride: null,
    });
  });

  it("resolves mock provider without API key", async () => {
    const { resolveModel } = await import("@/lib/providers/resolve");
    const model = await resolveModel({ userId: "u1", providerId: "mock", modelId: "mock-success" });
    expect(model.provider).toBe("mock");
  });

  it("rejects unknown providers and missing API keys", async () => {
    const { resolveModel } = await import("@/lib/providers/resolve");
    await expect(resolveModel({ userId: "u1", providerId: "missing", modelId: "x" })).rejects.toThrow(/Unknown/);
    await expect(resolveModel({ userId: "u1", providerId: "openai", modelId: "x" })).rejects.toThrow(/API key/);
  });

  it("resolves OpenAI and compatible providers with decrypted keys", async () => {
    const { resolveModel } = await import("@/lib/providers/resolve");
    await resolveModel({ userId: "u1", providerId: "openai", modelId: "gpt", apiKeyId: "k1" });
    expect(providerMocks.createOpenAI).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: "sk", baseURL: "https://api.openai.com/v1", compatibility: "strict" }),
    );

    providerMocks.getDecryptedApiKey.mockResolvedValue({
      providerId: "moonshot",
      plaintext: "mk",
      baseUrlOverride: "https://proxy.example.com/v1",
    });
    await resolveModel({ userId: "u1", providerId: "moonshot", modelId: "moon", apiKeyId: "k2" });
    expect(providerMocks.createOpenAI).toHaveBeenLastCalledWith(
      expect.objectContaining({
        apiKey: "mk",
        baseURL: "https://proxy.example.com/v1",
        compatibility: "compatible",
        name: "moonshot",
      }),
    );
  });

  it("resolves anthropic, google, and deepseek providers", async () => {
    const { resolveModel } = await import("@/lib/providers/resolve");
    providerMocks.getDecryptedApiKey.mockResolvedValue({
      providerId: "anthropic",
      plaintext: "ak",
      baseUrlOverride: null,
    });
    await resolveModel({ userId: "u1", providerId: "anthropic", modelId: "claude", apiKeyId: "k" });
    expect(providerMocks.createAnthropic).toHaveBeenCalled();

    providerMocks.getDecryptedApiKey.mockResolvedValue({
      providerId: "google",
      plaintext: "gk",
      baseUrlOverride: null,
    });
    await resolveModel({ userId: "u1", providerId: "google", modelId: "gemini", apiKeyId: "k" });
    expect(providerMocks.createGoogleGenerativeAI).toHaveBeenCalled();

    providerMocks.getDecryptedApiKey.mockResolvedValue({
      providerId: "deepseek",
      plaintext: "dk",
      baseUrlOverride: null,
    });
    await resolveModel({ userId: "u1", providerId: "deepseek", modelId: "deepseek-chat", apiKeyId: "k" });
    expect(providerMocks.createDeepSeek).toHaveBeenCalled();
  });

  it("rejects provider mismatches", async () => {
    const { resolveModel } = await import("@/lib/providers/resolve");
    providerMocks.getDecryptedApiKey.mockResolvedValue({
      providerId: "openai",
      plaintext: "sk",
      baseUrlOverride: null,
    });
    await expect(
      resolveModel({ userId: "u1", providerId: "deepseek", modelId: "deepseek-chat", apiKeyId: "k" }),
    ).rejects.toThrow(/mismatch/);
  });
});
