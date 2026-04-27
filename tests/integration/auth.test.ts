import { afterAll, describe, expect, it } from "vitest";
import {
  AuthError,
  createInvitation,
  createOrPromoteAdmin,
  getSessionUser,
  login,
  logout,
  registerWithInvite,
} from "@/lib/auth";
import { db } from "@/lib/db";

const suffix = `auth_${Date.now()}`;
const adminUsername = `admin_${suffix}`;
const userUsername = `user_${suffix}`;

describe("auth helpers", () => {
  afterAll(async () => {
    await db.user.deleteMany({ where: { username: { in: [adminUsername, userUsername] } } });
    await db.invitation.deleteMany({ where: { code: { contains: suffix } } });
  });

  it("creates admin, invitation, registration, login and logout sessions", async () => {
    const admin = await createOrPromoteAdmin({
      username: adminUsername,
      password: "admin-password-123",
    });
    expect(admin.isAdmin).toBe(true);

    const { code } = await createInvitation(admin.id);
    expect(code).toHaveLength(24);

    const registered = await registerWithInvite({
      code,
      username: userUsername,
      password: "friend-password-123",
      displayName: "Friend",
    });
    expect(registered.user.username).toBe(userUsername);

    await expect(
      registerWithInvite({
        code,
        username: `second_${suffix}`,
        password: "friend-password-123",
      }),
    ).rejects.toThrow(/already used/);

    const loggedIn = await login(userUsername, "friend-password-123");
    await expect(login(userUsername, "wrong-password")).rejects.toThrow(/Invalid/);
    await expect(getSessionUser(loggedIn.token)).resolves.toMatchObject({ username: userUsername });

    await logout(loggedIn.token);
    await expect(getSessionUser(loggedIn.token)).resolves.toBeNull();
  }, 15_000);

  it("covers admin and invitation failure branches", async () => {
    const plainUser = await db.user.create({
      data: { username: `plain_${suffix}`, passwordHash: "unused" },
    });
    await expect(createInvitation(plainUser.id)).rejects.toMatchObject({ status: 403 });

    const existing = await createOrPromoteAdmin({
      username: plainUser.username,
      password: "password-will-not-overwrite",
    });
    expect(existing.isAdmin).toBe(true);

    const expired = await db.invitation.create({
      data: {
        code: `expired_${suffix}`,
        createdBy: existing.id,
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    await expect(
      registerWithInvite({
        code: expired.code,
        username: `expired_user_${suffix}`,
        password: "friend-password-123",
      }),
    ).rejects.toThrow(/expired/);

    const authError = new AuthError("Custom", 418);
    expect(authError.status).toBe(418);
  }, 15_000);
});
