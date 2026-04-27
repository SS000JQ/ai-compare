import { z } from "zod";
import { createConversationWithTurn } from "@/lib/chat/conversations";
import { markTrackFailed, streamTrackToCallbacks } from "@/lib/chat/stream-track";
import { AuthError, requireUser } from "@/lib/auth";
import { createSseEvent, createSseEventText, sseHeaders } from "@/lib/sse/format";

const selectionSchema = z.object({
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  apiKeyId: z.string().optional().nullable(),
  label: z.string().optional().nullable(),
});

const compareSchema = z.object({
  conversationId: z.string().optional(),
  message: z.string().min(1).max(20_000),
  selections: z.array(selectionSchema).min(1).max(8),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = compareSchema.parse(await request.json());
    const created = await createConversationWithTurn({
      userId: user.id,
      conversationId: input.conversationId,
      message: input.message,
      selections: input.selections,
    });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const enqueue = (event: string, data: unknown) => {
          if (!closed) controller.enqueue(createSseEvent(event, data));
        };

        enqueue("conversation", { conversationId: created.conversationId, turnId: created.turnId });
        const jobs = created.tracks.map(async (track) => {
          enqueue("track-start", {
            trackId: track.id,
            providerId: track.providerId,
            modelId: track.modelId,
            label: track.label,
          });
          try {
            const content = await streamTrackToCallbacks({
              userId: user.id,
              trackId: track.id,
              turnIdx: created.turnIdx,
              onDelta: (text) => enqueue("track-delta", { trackId: track.id, text }),
              onTool: (event, data) => enqueue("track-tool", { trackId: track.id, event, data }),
            });
            enqueue("track-done", { trackId: track.id, content });
          } catch (error) {
            await markTrackFailed({ trackId: track.id, turnIdx: created.turnIdx, error });
            enqueue("track-error", {
              trackId: track.id,
              error: error instanceof Error ? error.message : "Track failed",
            });
          }
        });

        await Promise.allSettled(jobs);
        enqueue("all-done", { conversationId: created.conversationId, turnId: created.turnId });
        closed = true;
        controller.close();
      },
    });

    return new Response(stream, { headers: sseHeaders() });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : error instanceof z.ZodError ? 400 : 500;
    return new Response(
      createSseEventText("error", { error: status === 400 ? "Invalid compare payload" : "Unable to start compare" }),
      { status, headers: sseHeaders() },
    );
  }
}
