import type { LanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { getDecryptedApiKey } from "@/lib/keys";
import { getProvider } from "@/lib/providers/catalog";
import { createMockModel } from "@/lib/providers/mock-provider";

const DANGEROUS_PROTOCOLS = new Set(["file:", "ftp:", "gopher:", "javascript:"]);

export function validateBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Base URL must be a valid URL");
  }
  if (DANGEROUS_PROTOCOLS.has(url.protocol) || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("Base URL must use http or https");
  }
  return url.toString().replace(/\/$/, "");
}

export async function resolveModel(input: {
  userId: string;
  providerId: string;
  modelId: string;
  apiKeyId?: string | null;
}): Promise<LanguageModel> {
  const provider = getProvider(input.providerId);
  if (!provider) throw new Error("Unknown provider");

  if (provider.kind === "mock") {
    return createMockModel(input.modelId);
  }

  if (!input.apiKeyId) {
    throw new Error("API key is required for this provider");
  }

  const key = await getDecryptedApiKey(input.userId, input.apiKeyId);
  if (key.providerId !== input.providerId) {
    throw new Error("API key provider mismatch");
  }

  const baseURL = key.baseUrlOverride
    ? validateBaseUrl(key.baseUrlOverride)
    : provider.defaultBaseUrl
      ? validateBaseUrl(provider.defaultBaseUrl)
      : undefined;

  if (provider.requiresBaseUrlOverride && !baseURL) {
    throw new Error("Base URL is required for this provider");
  }

  if (provider.kind === "openai") {
    return createOpenAI({ apiKey: key.plaintext, baseURL, compatibility: "strict" })(input.modelId);
  }
  if (provider.kind === "anthropic") {
    return createAnthropic({ apiKey: key.plaintext, baseURL })(input.modelId);
  }
  if (provider.kind === "google") {
    return createGoogleGenerativeAI({ apiKey: key.plaintext, baseURL })(input.modelId);
  }
  if (provider.kind === "deepseek") {
    return createDeepSeek({ apiKey: key.plaintext, baseURL })(input.modelId);
  }

  return createOpenAI({
    apiKey: key.plaintext,
    baseURL,
    compatibility: "compatible",
    name: input.providerId,
  })(input.modelId);
}
