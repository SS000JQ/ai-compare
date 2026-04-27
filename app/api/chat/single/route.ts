import { z } from "zod";
import { createConversationWithTurn } from "@/lib/chat/conversations";
import { markTrackFailed, streamTrackToCallbacks } from "@/lib/chat/stream-track";
import { AuthError, requireUser } from "@/lib/auth";
import { createSseEvent, createSseEventText, sseHeaders } from "@/lib/sse/format";

const singleChatSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1).max(20_000),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  apiKeyId: z.string().optional().nullable(),
  label: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = singleChatSchema.parse(await request.json());
    const created = await createConversationWithTurn({
      userId: user.id,
      conversationId: input.conversationId,
      message: input.message,
      selections: [
        {
          providerId: input.providerId,
          modelId: input.modelId,
          apiKeyId: input.apiKeyId,
          label: input.label,
        },
      ],
    });
    const track = created.tracks[0];
    if (!track) throw new Error("Track was not created");

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const enqueue = (event: string, data: unknown) => {
          if (!closed) controller.enqueue(createSseEvent(event, data));
        };
        try {
          enqueue("meta", {
            conversationId: created.conversationId,
            turnId: created.turnId,
            turnIdx: created.turnIdx,
            trackId: track.id,
          });
          const content = await streamTrackToCallbacks({
            userId: user.id,
            trackId: track.id,
            turnIdx: created.turnIdx,
            onDelta: (text) => enqueue("delta", { trackId: track.id, text }),
            onTool: (event, data) => enqueue("tool", { trackId: track.id, event, data }),
          });
          enqueue("done", { trackId: track.id, content });
        } catch (error) {
          await markTrackFailed({ trackId: track.id, turnIdx: created.turnIdx, error });
          enqueue("error", {
            trackId: track.id,
            error: error instanceof Error ? error.message : "Stream failed",
          });
        } finally {
          closed = true;
          controller.close();
        }
      },
    });

    return new Response(stream, { headers: sseHeaders() });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : error instanceof z.ZodError ? 400 : 500;
    return new Response(
      createSseEventText("error", { error: status === 400 ? "Invalid chat payload" : "Unable to start chat" }),
      { status, headers: sseHeaders() },
    );
  }
}
