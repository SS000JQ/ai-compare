import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { AuthError, requireUser } from "@/lib/auth";
import { createConversationWithTurn } from "@/lib/chat/conversations";
import { db } from "@/lib/db";

const createConversationSchema = z.object({
  message: z.string().min(1).max(20_000),
  selections: z
    .array(
      z.object({
        providerId: z.string().min(1),
        modelId: z.string().min(1),
        apiKeyId: z.string().optional().nullable(),
        label: z.string().optional().nullable(),
      }),
    )
    .min(1)
    .max(8),
});

export async function GET() {
  try {
    const user = await requireUser();
    const conversations = await db.conversation.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return ok(conversations);
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to list conversations", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = createConversationSchema.parse(await request.json());
    return ok(await createConversationWithTurn({ userId: user.id, ...input }), { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid conversation payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail(error instanceof Error ? error.message : "Unable to create conversation", 400);
  }
}
