import { beforeEach, describe, expect, it, vi } from "vitest";

const streamMocks = vi.hoisted(() => ({
  db: {
    conversationTrack: { findFirst: vi.fn() },
    trackMessage: { updateMany: vi.fn() },
  },
  buildTrackMessages: vi.fn(),
  resolveModel: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: streamMocks.db }));
vi.mock("@/lib/chat/message-builder", () => ({ buildTrackMessages: streamMocks.buildTrackMessages }));
vi.mock("@/lib/providers/resolve", () => ({ resolveModel: streamMocks.resolveModel }));

describe("streamTrackToCallbacks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    streamMocks.db.conversationTrack.findFirst.mockResolvedValue({
      id: "track",
      providerId: "mock",
      modelId: "mock-success",
      apiKeyId: null,
    });
    streamMocks.buildTrackMessages.mockResolvedValue({
      messages: [{ role: "user", content: "Hi" }],
    });
  });

  it("streams deltas and persists the completed assistant message", async () => {
    const { createMockModel } = await import("@/lib/providers/mock-provider");
    const { streamTrackToCallbacks } = await import("@/lib/chat/stream-track");
    streamMocks.resolveModel.mockResolvedValue(createMockModel("mock-success"));
    const deltas: string[] = [];
    const content = await streamTrackToCallbacks({
      userId: "u1",
      trackId: "track",
      turnIdx: 1,
      onDelta: (text) => { deltas.push(text); },
    });

    expect(content).toBe("Mock response from mock-success");
    expect(deltas.join("")).toBe(content);
    expect(streamMocks.db.trackMessage.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "done", content }),
      }),
    );
  });

  it("throws if track is missing and can mark failed messages", async () => {
    const { markTrackFailed, streamTrackToCallbacks } = await import("@/lib/chat/stream-track");
    streamMocks.db.conversationTrack.findFirst.mockResolvedValue(null);
    await expect(
      streamTrackToCallbacks({ userId: "u1", trackId: "missing", turnIdx: 1, onDelta: vi.fn() }),
    ).rejects.toThrow(/Track not found/);

    await markTrackFailed({ trackId: "track", turnIdx: 1, error: "bad" });
    expect(streamMocks.db.trackMessage.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "failed", errorMessage: "Provider failed" }),
      }),
    );

    await markTrackFailed({ trackId: "track", turnIdx: 1, error: new Error("specific") });
    expect(streamMocks.db.trackMessage.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "failed", errorMessage: "specific" }),
      }),
    );
  });
});
