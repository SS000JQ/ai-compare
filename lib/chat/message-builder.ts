import type { CoreMessage } from "ai";
import { db } from "@/lib/db";

export type BuiltMessages = {
  messages: CoreMessage[];
};

type TurnRow = {
  idx: number;
  content: string;
};

type MessageRow = {
  turnIdx: number;
  role: string;
  status: string;
  content: string;
};

export function buildTrackMessagesFromRows(input: {
  systemPrompt?: string | null;
  turns: TurnRow[];
  messages: MessageRow[];
  throughTurnIdx?: number;
}): BuiltMessages {
  const messages: CoreMessage[] = [];
  const systemPrompt = input.systemPrompt?.trim();
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }

  const assistantByTurn = new Map(
    input.messages
      .filter((message) => message.role === "assistant" && message.status === "done" && message.content.trim())
      .map((message) => [message.turnIdx, message.content]),
  );
  const maxTurnIdx = input.throughTurnIdx ?? Number.POSITIVE_INFINITY;

  for (const turn of input.turns.filter((item) => item.idx <= maxTurnIdx).sort((a, b) => a.idx - b.idx)) {
    messages.push({ role: "user", content: turn.content });
    const assistant = assistantByTurn.get(turn.idx);
    if (assistant) {
      messages.push({ role: "assistant", content: assistant });
    }
  }

  return { messages };
}

export async function buildTrackMessages(trackId: string, throughTurnIdx?: number): Promise<BuiltMessages> {
  const track = await db.conversationTrack.findUnique({
    where: { id: trackId },
    include: {
      conversation: {
        include: {
          turns: { orderBy: { idx: "asc" } },
        },
      },
      messages: { orderBy: [{ turnIdx: "asc" }, { role: "asc" }] },
    },
  });
  if (!track) throw new Error("Track not found");

  return buildTrackMessagesFromRows({
    systemPrompt: track.conversation.systemPrompt,
    turns: track.conversation.turns,
    messages: track.messages,
    throughTurnIdx,
  });
}
