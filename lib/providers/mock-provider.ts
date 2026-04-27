import type { LanguageModel } from "ai";
import { MockLanguageModelV1, simulateReadableStream } from "ai/test";

export function createMockModel(modelId: string): LanguageModel {
  return new MockLanguageModelV1({
    provider: "mock",
    modelId,
    doGenerate: async () => {
      if (modelId.includes("fail")) {
        throw new Error("Mock provider failure");
      }
      return {
        rawCall: { rawPrompt: null, rawSettings: {} },
        finishReason: "stop",
        usage: { promptTokens: 1, completionTokens: 2 },
        text: `Mock response from ${modelId}`,
      };
    },
    doStream: async () => {
      if (modelId.includes("fail")) {
        throw new Error("Mock provider failure");
      }
      return {
        rawCall: { rawPrompt: null, rawSettings: {} },
        stream: simulateReadableStream({
          chunks: [
            { type: "text-delta", textDelta: "Mock " },
            { type: "text-delta", textDelta: `response from ${modelId}` },
            {
              type: "finish",
              finishReason: "stop",
              usage: { promptTokens: 1, completionTokens: 2 },
              response: {
                id: "mock-response",
                timestamp: new Date(0),
                modelId,
              },
              providerMetadata: undefined,
            },
          ],
          initialDelayInMs: null,
          chunkDelayInMs: null,
        }),
      };
    },
  });
}
