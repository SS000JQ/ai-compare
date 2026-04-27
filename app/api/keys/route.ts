import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { AuthError, requireUser } from "@/lib/auth";
import { createApiKey, keyInputSchema, listApiKeys } from "@/lib/keys";

export async function GET() {
  try {
    const user = await requireUser();
    return ok(await listApiKeys(user.id));
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to list API keys", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = keyInputSchema.extend({ apiKey: z.string().min(1).max(4096) }).parse(await request.json());
    const key = await createApiKey(user.id, input);
    return ok(key, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid API key payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail(error instanceof Error ? error.message : "Unable to create API key", 400);
  }
}
