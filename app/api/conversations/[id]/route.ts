import { fail, ok } from "@/lib/api-response";
import { AuthError, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser();
    const conversation = await db.conversation.findFirst({
      where: { id: params.id, userId: user.id },
      include: {
        turns: { orderBy: { idx: "asc" } },
        tracks: {
          orderBy: { orderIdx: "asc" },
          include: { messages: { orderBy: [{ turnIdx: "asc" }, { role: "asc" }] } },
        },
      },
    });
    if (!conversation) return fail("Conversation not found", 404);
    return ok(conversation);
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to load conversation", 500);
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser();
    const conversation = await db.conversation.findFirst({
      where: { id: params.id, userId: user.id },
    });
    if (!conversation) return fail("Conversation not found", 404);
    await db.conversation.delete({ where: { id: params.id } });
    return ok({ deleted: true });
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to delete conversation", 500);
  }
}

