import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { AuthError, createInvitation, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";

const createInviteSchema = z.object({
  expiresAt: z.string().datetime().optional(),
  expiresInDays: z.number().int().positive().max(3650).optional(),
});

export async function GET() {
  try {
    await requireAdmin();
    return ok(await db.invitation.findMany({ orderBy: { createdAt: "desc" }, take: 100 }));
  } catch (error) {
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to list invitations", 500);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    const input = createInviteSchema.parse(await request.json().catch(() => ({})));
    const expiresAt = input.expiresAt
      ? new Date(input.expiresAt)
      : input.expiresInDays
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
        : undefined;
    return ok(await createInvitation(admin.id, expiresAt), {
      status: 201,
    });
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid invitation payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Unable to create invitation", 500);
  }
}
