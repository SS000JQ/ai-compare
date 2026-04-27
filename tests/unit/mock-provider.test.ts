import { streamText } from "ai";
import { describe, expect, it } from "vitest";
import { createMockModel } from "@/lib/providers/mock-provider";

describe("mock provider", () => {
  it("streams v4 text-delta parts", async () => {
    const result = streamText({
      model: createMockModel("mock-success"),
      messages: [{ role: "user", content: "Hi" }],
    });
    let content = "";
    for await (const part of result.fullStream) {
      if (part.type === "text-delta") content += part.textDelta;
    }
    expect(content).toBe("Mock response from mock-success");
  });

  it("can fail deterministically", async () => {
    const result = streamText({
      model: createMockModel("mock-fail"),
      messages: [{ role: "user", content: "Hi" }],
    });
    let error: unknown = null;
    for await (const part of result.fullStream) {
      if (part.type === "error") {
        error = part.error;
      }
    }
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/Mock provider failure/);
  });
});
