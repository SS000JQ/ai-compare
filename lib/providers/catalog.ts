export type ProviderKind = "openai" | "anthropic" | "google" | "deepseek" | "openai-compatible" | "mock";

export type ProviderCatalogItem = {
  id: string;
  name: string;
  kind: ProviderKind;
  defaultBaseUrl?: string;
  defaultModels: string[];
  supportsVision: boolean;
  supportsPdf: boolean;
  supportsTools: boolean;
  requiresBaseUrlOverride?: boolean;
  region: "global" | "china" | "custom" | "test";
  alternativeEndpoints?: Array<{ label: string; url: string }>;
};

export const providerCatalog: ProviderCatalogItem[] = [
  {
    id: "openai",
    name: "OpenAI",
    kind: "openai",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModels: ["gpt-4o", "gpt-4o-mini", "gpt-4.1-mini"],
    supportsVision: true,
    supportsPdf: true,
    supportsTools: true,
    region: "global",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    kind: "anthropic",
    defaultBaseUrl: "https://api.anthropic.com",
    defaultModels: ["claude-3-5-sonnet-20241022", "claude-3-5-haiku-20241022"],
    supportsVision: true,
    supportsPdf: true,
    supportsTools: true,
    region: "global",
  },
  {
    id: "google",
    name: "Google Gemini",
    kind: "google",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModels: ["gemini-1.5-pro", "gemini-1.5-flash"],
    supportsVision: true,
    supportsPdf: true,
    supportsTools: true,
    region: "global",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    kind: "deepseek",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    defaultModels: ["deepseek-chat", "deepseek-reasoner"],
    supportsVision: false,
    supportsPdf: false,
    supportsTools: true,
    region: "china",
  },
  {
    id: "moonshot",
    name: "Moonshot / Kimi",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.moonshot.cn/v1",
    defaultModels: ["moonshot-v1-8k", "moonshot-v1-32k", "kimi-k2-0711-preview"],
    supportsVision: true,
    supportsPdf: true,
    supportsTools: true,
    region: "china",
  },
  {
    id: "minimax",
    name: "MiniMax",
    kind: "openai-compatible",
    defaultBaseUrl: "https://api.minimaxi.com/v1",
    defaultModels: ["MiniMax-M1", "abab6.5s-chat"],
    supportsVision: true,
    supportsPdf: false,
    supportsTools: true,
    region: "china",
    alternativeEndpoints: [{ label: "MiniMax standard", url: "https://api.minimaxi.com/v1" }],
  },
  {
    id: "zhipu",
    name: "Zhipu GLM",
    kind: "openai-compatible",
    defaultBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModels: ["glm-4", "glm-4-plus", "glm-4-flash"],
    supportsVision: true,
    supportsPdf: false,
    supportsTools: true,
    region: "china",
  },
  {
    id: "dashscope",
    name: "Alibaba DashScope / Qwen",
    kind: "openai-compatible",
    defaultBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModels: ["qwen-plus", "qwen-max", "qwen-turbo"],
    supportsVision: true,
    supportsPdf: true,
    supportsTools: true,
    region: "china",
  },
  {
    id: "custom-openai",
    name: "Custom OpenAI-compatible",
    kind: "openai-compatible",
    defaultModels: ["custom-model"],
    supportsVision: true,
    supportsPdf: false,
    supportsTools: true,
    requiresBaseUrlOverride: true,
    region: "custom",
  },
  {
    id: "mock",
    name: "Mock Provider",
    kind: "mock",
    defaultModels: ["mock-success", "mock-fail"],
    supportsVision: false,
    supportsPdf: false,
    supportsTools: true,
    region: "test",
  },
];

export function getProvider(providerId: string): ProviderCatalogItem | undefined {
  return providerCatalog.find((provider) => provider.id === providerId);
}
