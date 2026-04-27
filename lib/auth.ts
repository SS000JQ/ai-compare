import { randomBytes, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { getSessionTokenFromCookies } from "@/lib/session-cookie";

const SESSION_DAYS = 30;
const INVITE_BYTES = 18;

export type PublicUser = {
  id: string;
  username: string;
  displayName: string | null;
  isAdmin: boolean;
};

export type AuthSession = {
  token: string;
  expiresAt: Date;
  user: PublicUser;
};

export class AuthError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function publicUser(user: Pick<User, "id" | "username" | "displayName" | "isAdmin">): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    isAdmin: user.isAdmin,
  };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createToken(): string {
  return randomBytes(32).toString("base64url");
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function parseAdminUsernames(): Set<string> {
  return new Set(
    (process.env.ADMIN_USERNAMES ?? "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

async function createSession(user: User): Promise<AuthSession> {
  const token = createToken();
  const expiresAt = addDays(new Date(), SESSION_DAYS);
  await db.session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt,
    },
  });
  return { token, expiresAt, user: publicUser(user) };
}

export async function createInvitation(createdBy: string, expiresAt?: Date): Promise<{ code: string }> {
  const creator = await db.user.findUnique({ where: { id: createdBy } });
  if (!creator?.isAdmin) {
    throw new AuthError("Admin access required", 403);
  }

  const code = randomBytes(INVITE_BYTES).toString("base64url");
  await db.invitation.create({
    data: { code, createdBy, expiresAt },
  });
  return { code };
}

export async function registerWithInvite(input: {
  code: string;
  username: string;
  password: string;
  displayName?: string;
}): Promise<AuthSession> {
  const invitation = await db.invitation.findUnique({ where: { code: input.code } });
  if (!invitation || invitation.usedBy || invitation.usedAt) {
    throw new AuthError("Invitation is invalid or already used");
  }
  if (invitation.expiresAt && invitation.expiresAt.getTime() < Date.now()) {
    throw new AuthError("Invitation has expired");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const adminNames = parseAdminUsernames();
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        username: input.username,
        displayName: input.displayName || null,
        passwordHash,
        isAdmin: adminNames.has(input.username.toLowerCase()),
      },
    });
    await tx.invitation.update({
      where: { id: invitation.id },
      data: { usedBy: created.id, usedAt: new Date() },
    });
    return created;
  });

  return createSession(user);
}

export async function login(username: string, password: string): Promise<AuthSession> {
  const user = await db.user.findUnique({ where: { username } });
  if (!user) {
    throw new AuthError("Invalid username or password", 401);
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AuthError("Invalid username or password", 401);
  }
  return createSession(user);
}

export async function getSessionUser(token?: string | null): Promise<PublicUser | null> {
  const rawToken = token ?? getSessionTokenFromCookies();
  if (!rawToken) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: true },
  });
  if (!session || session.expiresAt.getTime() < Date.now()) {
    if (session) await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return publicUser(session.user);
}

export async function requireUser(token?: string | null): Promise<PublicUser> {
  const user = await getSessionUser(token);
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  return user;
}

export async function requireAdmin(token?: string | null): Promise<PublicUser> {
  const user = await requireUser(token);
  if (!user.isAdmin) {
    throw new AuthError("Admin access required", 403);
  }
  return user;
}

export async function logout(token?: string | null): Promise<void> {
  const rawToken = token ?? getSessionTokenFromCookies();
  if (!rawToken) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(rawToken) } });
}

export async function createOrPromoteAdmin(input: {
  username: string;
  password: string;
  displayName?: string;
}): Promise<PublicUser> {
  const existing = await db.user.findUnique({ where: { username: input.username } });
  if (existing) {
    const user = existing.isAdmin
      ? existing
      : await db.user.update({ where: { id: existing.id }, data: { isAdmin: true } });
    return publicUser(user);
  }

  const user = await db.user.create({
    data: {
      username: input.username,
      displayName: input.displayName ?? null,
      passwordHash: await bcrypt.hash(input.password, 12),
      isAdmin: true,
    },
  });
  return publicUser(user);
}
