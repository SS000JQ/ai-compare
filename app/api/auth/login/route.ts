import { z } from "zod";
import { AuthError, login } from "@/lib/auth";
import { fail, ok } from "@/lib/api-response";
import { setSessionCookie } from "@/lib/session-cookie";

const loginSchema = z.object({
  username: z.string().min(1).max(80),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  try {
    const input = loginSchema.parse(await request.json());
    const session = await login(input.username, input.password);
    setSessionCookie(session.token, session.expiresAt);
    return ok({ user: session.user });
  } catch (error) {
    if (error instanceof z.ZodError) return fail("Invalid login payload", 400);
    if (error instanceof AuthError) return fail(error.message, error.status);
    return fail("Login failed", 500);
  }
}
