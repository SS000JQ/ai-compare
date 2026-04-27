import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { AuthError, requireUser } from "@/lib/auth";
import { deleteApiKey, keyInputSchema, keyUpdateSchema, updateApiKey } from "@/lib/keys";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser();
    const input = keyInputSchema.parse(await request.json());
    return ok(await updateApiKey(user.id, params.id, input));
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid API key payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail(error instanceof Error ? error.message : "Unable to update API key", 400);
  }
}

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser();
    const input = keyUpdateSchema.parse(await request.json());
    return ok(await updateApiKey(user.id, params.id, input));
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid API key payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail(error instanceof Error ? error.message : "Unable to update API key", 400);
  }
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  try {
    const user = await requireUser();
    await deleteApiKey(user.id, params.id);
    return ok({ deleted: true });
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail(error instanceof Error ? error.message : "Unable to delete API key", 404);
  }
}
