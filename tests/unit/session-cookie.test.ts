import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieStore = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: () => cookieStore,
}));

describe("session cookie helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gets, sets and clears the secure cookie", async () => {
    const { SESSION_COOKIE_NAME, clearSessionCookie, getSessionTokenFromCookies, setSessionCookie } = await import(
      "@/lib/session-cookie"
    );
    cookieStore.get.mockReturnValue({ value: "token" });
    expect(getSessionTokenFromCookies()).toBe("token");

    const expires = new Date("2030-01-01");
    setSessionCookie("new-token", expires);
    expect(cookieStore.set).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      "new-token",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", expires }),
    );

    clearSessionCookie();
    expect(cookieStore.set).toHaveBeenLastCalledWith(
      SESSION_COOKIE_NAME,
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
  });

  it("returns null when no cookie exists", async () => {
    const { getSessionTokenFromCookies } = await import("@/lib/session-cookie");
    cookieStore.get.mockReturnValue(undefined);
    expect(getSessionTokenFromCookies()).toBeNull();
  });
});
