import { streamText } from "ai";
import { db } from "@/lib/db";
import { buildTrackMessages } from "@/lib/chat/message-builder";
import { resolveModel } from "@/lib/providers/resolve";

export async function streamTrackToCallbacks(input: {
  userId: string;
  trackId: string;
  turnIdx: number;
  onDelta: (text: string) => void | Promise<void>;
  onTool?: (event: string, data: unknown) => void | Promise<void>;
}): Promise<string> {
  const track = await db.conversationTrack.findFirst({
    where: { id: input.trackId, conversation: { userId: input.userId } },
  });
  if (!track) throw new Error("Track not found");

  await db.trackMessage.updateMany({
    where: { trackId: track.id, turnIdx: input.turnIdx, role: "assistant" },
    data: { status: "streaming", startedAt: new Date(), errorMessage: null },
  });

  const { messages } = await buildTrackMessages(track.id, input.turnIdx);
  const model = await resolveModel({
    userId: input.userId,
    providerId: track.providerId,
    modelId: track.modelId,
    apiKeyId: track.apiKeyId,
  });

  let content = "";
  let firstTokenAt: Date | null = null;
  const result = streamText({ model, messages });

  for await (const part of result.fullStream) {
    if (part.type === "text-delta") {
      if (!firstTokenAt) firstTokenAt = new Date();
      content += part.textDelta;
      await input.onDelta(part.textDelta);
    } else if (
      part.type === "tool-call" ||
      part.type === "tool-call-streaming-start" ||
      part.type === "tool-call-delta"
    ) {
      await input.onTool?.(part.type, part);
    } else if (part.type === "error") {
      throw part.error instanceof Error ? part.error : new Error("Provider stream failed");
    }
  }

  const usage = await result.usage.catch(() => undefined);
  await db.trackMessage.updateMany({
    where: { trackId: track.id, turnIdx: input.turnIdx, role: "assistant" },
    data: {
      status: "done",
      content,
      firstTokenAt,
      finishedAt: new Date(),
      promptTokens: usage?.promptTokens,
      completionTokens: usage?.completionTokens,
    },
  });

  return content;
}

export async function markTrackFailed(input: {
  trackId: string;
  turnIdx: number;
  error: unknown;
}): Promise<void> {
  await db.trackMessage.updateMany({
    where: { trackId: input.trackId, turnIdx: input.turnIdx, role: "assistant" },
    data: {
      status: "failed",
      errorMessage: input.error instanceof Error ? input.error.message : "Provider failed",
      finishedAt: new Date(),
    },
  });
}
