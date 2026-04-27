import { z } from "zod";
import { addTrackToConversation } from "@/lib/chat/conversations";
import { markTrackFailed, streamTrackToCallbacks } from "@/lib/chat/stream-track";
import { AuthError, requireUser } from "@/lib/auth";
import { createSseEvent, createSseEventText, sseHeaders } from "@/lib/sse/format";

const addTrackSchema = z.object({
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  apiKeyId: z.string().optional().nullable(),
  label: z.string().optional().nullable(),
  backfill: z.boolean().default(true),
});

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser();
    const input = addTrackSchema.parse(await request.json());
    const added = await addTrackToConversation({
      userId: user.id,
      conversationId: params.id,
      selection: input,
    });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const enqueue = (event: string, data: unknown) => {
          if (!closed) controller.enqueue(createSseEvent(event, data));
        };

        enqueue("track-created", {
          trackId: added.track.id,
          providerId: added.track.providerId,
          modelId: added.track.modelId,
          created: added.created,
        });

        if (input.backfill) {
          for (let index = 0; index < added.turns.length; index += 1) {
            const turn = added.turns[index];
            if (!turn) continue;
            enqueue("backfill-turn-start", {
              trackId: added.track.id,
              turnIdx: turn.idx,
              current: index + 1,
              total: added.turns.length,
            });
            try {
              const content = await streamTrackToCallbacks({
                userId: user.id,
                trackId: added.track.id,
                turnIdx: turn.idx,
                onDelta: (text) => enqueue("backfill-delta", { trackId: added.track.id, turnIdx: turn.idx, text }),
              });
              enqueue("backfill-turn-done", { trackId: added.track.id, turnIdx: turn.idx, content });
            } catch (error) {
              await markTrackFailed({ trackId: added.track.id, turnIdx: turn.idx, error });
              enqueue("backfill-error", {
                trackId: added.track.id,
                turnIdx: turn.idx,
                error: error instanceof Error ? error.message : "Backfill failed",
              });
            }
          }
        }

        enqueue("backfill-done", { trackId: added.track.id });
        closed = true;
        controller.close();
      },
    });

    return new Response(stream, { headers: sseHeaders() });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : error instanceof z.ZodError ? 400 : 500;
    return new Response(
      createSseEventText("backfill-error", { error: status === 400 ? "Invalid track payload" : "Unable to add track" }),
      { status, headers: sseHeaders() },
    );
  }
}
