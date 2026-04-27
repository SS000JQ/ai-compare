import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getProvider } from "@/lib/providers/catalog";

export type ModelSelection = {
  providerId: string;
  modelId: string;
  apiKeyId?: string | null;
  label?: string | null;
};

async function upsertTurnMessages(
  tx: Prisma.TransactionClient,
  input: {
    trackId: string;
    turnIdx: number;
    userContent: string;
  },
) {
  await tx.trackMessage.upsert({
    where: {
      trackId_turnIdx_role: {
        trackId: input.trackId,
        turnIdx: input.turnIdx,
        role: "user",
      },
    },
    create: {
      trackId: input.trackId,
      turnIdx: input.turnIdx,
      role: "user",
      status: "done",
      content: input.userContent,
    },
    update: {
      status: "done",
      content: input.userContent,
    },
  });
  await tx.trackMessage.upsert({
    where: {
      trackId_turnIdx_role: {
        trackId: input.trackId,
        turnIdx: input.turnIdx,
        role: "assistant",
      },
    },
    create: {
      trackId: input.trackId,
      turnIdx: input.turnIdx,
      role: "assistant",
      status: "pending",
      content: "",
    },
    update: {},
  });
}

function colorHue(index: number): number {
  return (index * 67 + 12) % 360;
}

function titleFromMessage(message: string): string {
  const trimmed = message.trim().replace(/\s+/g, " ");
  return trimmed.length > 48 ? `${trimmed.slice(0, 48)}...` : trimmed || "New conversation";
}

export async function createConversationWithTurn(input: {
  userId: string;
  message: string;
  selections: ModelSelection[];
  conversationId?: string;
}) {
  if (input.selections.length === 0) {
    throw new Error("At least one model is required");
  }
  for (const selection of input.selections) {
    if (!getProvider(selection.providerId)) throw new Error(`Unknown provider: ${selection.providerId}`);
  }

  return db.$transaction(async (tx) => {
    const conversation = input.conversationId
      ? await tx.conversation.findFirst({
          where: { id: input.conversationId, userId: input.userId },
          include: { tracks: true },
        })
      : await tx.conversation.create({
          data: { userId: input.userId, title: titleFromMessage(input.message) },
          include: { tracks: true },
        });

    if (!conversation) throw new Error("Conversation not found");

    const lastTurn = await tx.conversationTurn.findFirst({
      where: { conversationId: conversation.id },
      orderBy: { idx: "desc" },
    });
    const turnIdx = (lastTurn?.idx ?? 0) + 1;
    const turn = await tx.conversationTurn.create({
      data: {
        conversationId: conversation.id,
        idx: turnIdx,
        content: input.message,
      },
    });

    const existingTracks = await tx.conversationTrack.findMany({
      where: { conversationId: conversation.id },
      orderBy: { orderIdx: "asc" },
    });
    const tracks = [...existingTracks];

    for (const selection of input.selections) {
      const existing = tracks.find(
        (track) =>
          track.providerId === selection.providerId &&
          track.modelId === selection.modelId &&
          (track.apiKeyId ?? null) === (selection.apiKeyId ?? null),
      );
      if (existing) continue;

      const track = await tx.conversationTrack.create({
        data: {
          conversationId: conversation.id,
          providerId: selection.providerId,
          modelId: selection.modelId,
          apiKeyId: selection.apiKeyId ?? null,
          label: selection.label ?? null,
          orderIdx: tracks.length,
          colorHue: colorHue(tracks.length),
        },
      });
      tracks.push(track);
    }

    const selectedTracks = tracks.filter((track) =>
      input.selections.some(
        (selection) =>
          selection.providerId === track.providerId &&
          selection.modelId === track.modelId &&
          (selection.apiKeyId ?? null) === (track.apiKeyId ?? null),
      ),
    );

    for (const track of selectedTracks) {
      await upsertTurnMessages(tx, {
        trackId: track.id,
        turnIdx,
        userContent: input.message,
      });
    }

    await tx.conversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    return { conversationId: conversation.id, turnId: turn.id, turnIdx, tracks: selectedTracks };
  });
}

export async function addTrackToConversation(input: {
  userId: string;
  conversationId: string;
  selection: ModelSelection;
}) {
  if (!getProvider(input.selection.providerId)) throw new Error("Unknown provider");

  return db.$transaction(async (tx) => {
    const conversation = await tx.conversation.findFirst({
      where: { id: input.conversationId, userId: input.userId },
      include: { tracks: true, turns: { orderBy: { idx: "asc" } } },
    });
    if (!conversation) throw new Error("Conversation not found");

    const existing = conversation.tracks.find(
      (track) =>
        track.providerId === input.selection.providerId &&
        track.modelId === input.selection.modelId &&
        (track.apiKeyId ?? null) === (input.selection.apiKeyId ?? null),
    );
    if (existing) return { track: existing, turns: conversation.turns, created: false };

    const track = await tx.conversationTrack.create({
      data: {
        conversationId: conversation.id,
        providerId: input.selection.providerId,
        modelId: input.selection.modelId,
        apiKeyId: input.selection.apiKeyId ?? null,
        label: input.selection.label ?? null,
        orderIdx: conversation.tracks.length,
        colorHue: colorHue(conversation.tracks.length),
      },
    });

    for (const turn of conversation.turns) {
      await upsertTurnMessages(tx, {
        trackId: track.id,
        turnIdx: turn.idx,
        userContent: turn.content,
      });
    }

    return { track, turns: conversation.turns, created: true };
  });
}
