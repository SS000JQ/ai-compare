import { z } from "zod";
import { AuthError, registerWithInvite } from "@/lib/auth";
import { fail, ok } from "@/lib/api-response";
import { setSessionCookie } from "@/lib/session-cookie";

const registerSchema = z.object({
  code: z.string().min(8).max(200),
  username: z.string().min(3).max(80),
  displayName: z.string().min(1).max(120).optional(),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  try {
    const input = registerSchema.parse(await request.json());
    const session = await registerWithInvite(input);
    setSessionCookie(session.token, session.expiresAt);
    return ok({ user: session.user }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid registration payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Registration failed", 500);
  }
}
