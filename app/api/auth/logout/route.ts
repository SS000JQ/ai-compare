import { fail, ok } from "@/lib/api-response";
import { logout } from "@/lib/auth";
import { clearSessionCookie } from "@/lib/session-cookie";

export async function POST() {
  try {
    await logout();
    clearSessionCookie();
    return ok({ loggedOut: true });
  } catch {
    return fail("Logout failed", 500);
  }
}
