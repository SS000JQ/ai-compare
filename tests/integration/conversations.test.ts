import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addTrackToConversation, createConversationWithTurn } from "@/lib/chat/conversations";
import { db } from "@/lib/db";

const username = `conv_${Date.now()}`;
let userId = "";

describe("conversation helpers", () => {
  beforeAll(async () => {
    const user = await db.user.create({
      data: { username, passwordHash: "unused" },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { id: userId } });
  });

  it("creates a shared turn and per-track messages", async () => {
    const created = await createConversationWithTurn({
      userId,
      message: "What is 2+2?",
      selections: [
        { providerId: "mock", modelId: "mock-success" },
        { providerId: "mock", modelId: "mock-fail" },
      ],
    });
    expect(created.tracks).toHaveLength(2);

    const messages = await db.trackMessage.findMany({
      where: { trackId: { in: created.tracks.map((track) => track.id) } },
    });
    expect(messages).toHaveLength(4);
    expect(messages.filter((message) => message.role === "user")).toHaveLength(2);
    expect(messages.filter((message) => message.role === "assistant")).toHaveLength(2);
  });

  it("adds a new track with backfill placeholders without duplicating existing tracks", async () => {
    const created = await createConversationWithTurn({
      userId,
      message: "First turn",
      selections: [{ providerId: "mock", modelId: "mock-success" }],
    });
    const added = await addTrackToConversation({
      userId,
      conversationId: created.conversationId,
      selection: { providerId: "mock", modelId: "mock-extra" },
    });
    expect(added.created).toBe(true);
    expect(added.turns.length).toBeGreaterThanOrEqual(1);

    const again = await addTrackToConversation({
      userId,
      conversationId: created.conversationId,
      selection: { providerId: "mock", modelId: "mock-extra" },
    });
    expect(again.created).toBe(false);
    expect(again.track.id).toBe(added.track.id);
  });
});
