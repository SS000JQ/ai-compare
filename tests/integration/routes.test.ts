import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as providersGet } from "@/app/api/providers/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { POST as registerPost } from "@/app/api/auth/register-with-invite/route";
import { GET as keysGet, POST as keysPost } from "@/app/api/keys/route";
import { DELETE as keyDelete, PATCH as keyPatch } from "@/app/api/keys/[id]/route";
import { GET as conversationsGet, POST as conversationsPost } from "@/app/api/conversations/route";
import { GET as conversationGet } from "@/app/api/conversations/[id]/route";
import { POST as comparePost } from "@/app/api/chat/compare/route";
import { POST as singlePost } from "@/app/api/chat/single/route";
import { POST as addTrackPost } from "@/app/api/conversations/[id]/tracks/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { GET as invitationsGet, POST as invitationsPost } from "@/app/api/admin/invitations/route";
import { SseParser } from "@/lib/sse/parse";

const AuthErrorMock = vi.hoisted(() => {
  return class AuthError extends Error {
    status: number;
    constructor(message: string, status = 400) {
      super(message);
      this.status = status;
    }
  };
});

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  requireAdmin: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  registerWithInvite: vi.fn(),
  createInvitation: vi.fn(),
  setSessionCookie: vi.fn(),
  clearSessionCookie: vi.fn(),
  listApiKeys: vi.fn(),
  createApiKey: vi.fn(),
  updateApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
  createConversationWithTurn: vi.fn(),
  addTrackToConversation: vi.fn(),
  streamTrackToCallbacks: vi.fn(),
  markTrackFailed: vi.fn(),
  saveUploadedFile: vi.fn(),
  db: {
    conversation: { findMany: vi.fn(), findFirst: vi.fn() },
    uploadedFile: { findMany: vi.fn() },
    invitation: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/auth", () => ({
  AuthError: AuthErrorMock,
  requireUser: mocks.requireUser,
  requireAdmin: mocks.requireAdmin,
  login: mocks.login,
  logout: mocks.logout,
  registerWithInvite: mocks.registerWithInvite,
  createInvitation: mocks.createInvitation,
}));

vi.mock("@/lib/session-cookie", () => ({
  setSessionCookie: mocks.setSessionCookie,
  clearSessionCookie: mocks.clearSessionCookie,
  getSessionTokenFromCookies: vi.fn(),
}));

vi.mock("@/lib/keys", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/keys")>();
  return {
    ...actual,
    listApiKeys: mocks.listApiKeys,
    createApiKey: mocks.createApiKey,
    updateApiKey: mocks.updateApiKey,
    deleteApiKey: mocks.deleteApiKey,
  };
});

vi.mock("@/lib/chat/conversations", () => ({
  createConversationWithTurn: mocks.createConversationWithTurn,
  addTrackToConversation: mocks.addTrackToConversation,
}));

vi.mock("@/lib/chat/stream-track", () => ({
  streamTrackToCallbacks: mocks.streamTrackToCallbacks,
  markTrackFailed: mocks.markTrackFailed,
}));

vi.mock("@/lib/files", () => ({
  saveUploadedFile: mocks.saveUploadedFile,
}));

vi.mock("@/lib/db", () => ({
  db: mocks.db,
}));

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function json(response: Response) {
  return response.json() as Promise<{ success: boolean; data: unknown; error: string | null }>;
}

async function sse(response: Response) {
  const text = await response.text();
  const parser = new SseParser();
  return [...parser.push(text), ...parser.flush()];
}

describe("route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ id: "u1", username: "user", displayName: null, isAdmin: false });
    mocks.requireAdmin.mockResolvedValue({ id: "admin", username: "admin", displayName: null, isAdmin: true });
  });

  it("returns provider catalog", async () => {
    const payload = await json(await providersGet());
    expect(payload.success).toBe(true);
    expect(JSON.stringify(payload.data)).toContain("openai");
  });

  it("handles login, register and logout routes", async () => {
    mocks.login.mockResolvedValue({
      token: "token",
      expiresAt: new Date("2030-01-01"),
      user: { id: "u1", username: "user", displayName: null, isAdmin: false },
    });
    expect((await json(await loginPost(jsonRequest({ username: "user", password: "password123" })))).success).toBe(
      true,
    );

    mocks.registerWithInvite.mockResolvedValue({
      token: "token",
      expiresAt: new Date("2030-01-01"),
      user: { id: "u2", username: "new", displayName: null, isAdmin: false },
    });
    expect(
      (
        await json(
          await registerPost(
            jsonRequest({ code: "invite-code", username: "new", password: "password123" }),
          ),
        )
      ).success,
    ).toBe(true);

    expect((await json(await logoutPost())).success).toBe(true);

    expect((await loginPost(jsonRequest({ username: "", password: "short" }))).status).toBe(400);
    mocks.login.mockRejectedValueOnce(new AuthErrorMock("Nope", 401));
    expect((await loginPost(jsonRequest({ username: "user", password: "password123" }))).status).toBe(401);

    mocks.registerWithInvite.mockRejectedValueOnce(new AuthErrorMock("Bad invite", 400));
    expect(
      (await registerPost(jsonRequest({ code: "invite-code", username: "new", password: "password123" }))).status,
    ).toBe(400);
    expect((await registerPost(jsonRequest({ code: "bad", username: "x", password: "short" }))).status).toBe(400);
  });

  it("handles API key route CRUD without returning secrets", async () => {
    mocks.listApiKeys.mockResolvedValue([{ id: "k1", providerId: "mock", label: "Mock" }]);
    expect((await json(await keysGet())).data).toEqual([{ id: "k1", providerId: "mock", label: "Mock" }]);

    mocks.createApiKey.mockResolvedValue({ id: "k2", providerId: "mock", label: "Mock" });
    expect(
      (await json(await keysPost(jsonRequest({ providerId: "mock", label: "Mock", apiKey: "secret" })))).success,
    ).toBe(true);

    mocks.updateApiKey.mockResolvedValue({ id: "k2", providerId: "mock", label: "Renamed" });
    expect(
      (
        await json(
          await keyPatch(jsonRequest({ providerId: "mock", label: "Renamed" }), { params: { id: "k2" } }),
        )
      ).success,
    ).toBe(true);

    expect((await json(await keyDelete(new Request("http://localhost"), { params: { id: "k2" } }))).success).toBe(
      true,
    );

    expect((await keysPost(jsonRequest({ providerId: "mock", label: "" }))).status).toBe(400);
    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect((await keysGet()).status).toBe(401);

    expect((await keyPatch(jsonRequest({ providerId: "mock", label: "" }), { params: { id: "k2" } })).status).toBe(
      400,
    );
    mocks.updateApiKey.mockRejectedValueOnce(new Error("missing"));
    expect(
      (await keyPatch(jsonRequest({ providerId: "mock", label: "Renamed" }), { params: { id: "missing" } })).status,
    ).toBe(400);
    mocks.deleteApiKey.mockRejectedValueOnce(new Error("missing"));
    expect((await keyDelete(new Request("http://localhost"), { params: { id: "missing" } })).status).toBe(404);
  });

  it("handles conversation list, create and detail routes", async () => {
    mocks.db.conversation.findMany.mockResolvedValue([{ id: "c1" }]);
    expect((await json(await conversationsGet())).data).toEqual([{ id: "c1" }]);

    mocks.createConversationWithTurn.mockResolvedValue({ conversationId: "c1", turnId: "t1", turnIdx: 1, tracks: [] });
    expect(
      (
        await json(
          await conversationsPost(
            jsonRequest({
              message: "Hi",
              selections: [{ providerId: "mock", modelId: "mock-success" }],
            }),
          ),
        )
      ).success,
    ).toBe(true);

    mocks.db.conversation.findFirst.mockResolvedValue({ id: "c1", userId: "u1" });
    expect((await json(await conversationGet(new Request("http://localhost"), { params: { id: "c1" } }))).data).toEqual(
      { id: "c1", userId: "u1" },
    );

    mocks.db.conversation.findFirst.mockResolvedValueOnce(null);
    expect((await conversationGet(new Request("http://localhost"), { params: { id: "missing" } })).status).toBe(404);

    expect((await conversationsPost(jsonRequest({ message: "", selections: [] }))).status).toBe(400);
    mocks.createConversationWithTurn.mockRejectedValueOnce(new Error("bad create"));
    expect(
      (
        await conversationsPost(
          jsonRequest({ message: "Hi", selections: [{ providerId: "mock", modelId: "mock-success" }] }),
        )
      ).status,
    ).toBe(400);
  });

  it("keeps compare SSE open when one track fails", async () => {
    mocks.createConversationWithTurn.mockResolvedValue({
      conversationId: "c1",
      turnId: "t1",
      turnIdx: 1,
      tracks: [
        { id: "track-ok", providerId: "mock", modelId: "mock-success", label: null },
        { id: "track-bad", providerId: "mock", modelId: "mock-fail", label: null },
      ],
    });
    mocks.streamTrackToCallbacks.mockImplementation(
      async ({ trackId, onDelta }: { trackId: string; onDelta: (text: string) => void }) => {
        if (trackId === "track-bad") throw new Error("failed one");
        onDelta("ok");
        return "ok";
      },
    );

    const events = await sse(
      await comparePost(
        jsonRequest({
          message: "Hi",
          selections: [
            { providerId: "mock", modelId: "mock-success" },
            { providerId: "mock", modelId: "mock-fail" },
          ],
        }),
      ),
    );
    expect(events.map((event) => event.event)).toEqual(
      expect.arrayContaining(["track-delta", "track-error", "track-done", "all-done"]),
    );
    expect(JSON.stringify(events)).toContain("track-ok");
    expect(JSON.stringify(events)).toContain("track-bad");
  });

  it("streams single chat and track backfill routes", async () => {
    mocks.createConversationWithTurn.mockResolvedValue({
      conversationId: "c1",
      turnId: "t1",
      turnIdx: 1,
      tracks: [{ id: "track-ok", providerId: "mock", modelId: "mock-success", label: null }],
    });
    mocks.streamTrackToCallbacks.mockImplementation(
      async ({ onDelta }: { onDelta: (text: string) => void }) => {
        onDelta("hello");
        return "hello";
      },
    );
    expect(
      (await sse(await singlePost(jsonRequest({ message: "Hi", providerId: "mock", modelId: "mock-success" })))).map(
        (event) => event.event,
      ),
    ).toEqual(expect.arrayContaining(["meta", "delta", "done"]));

    mocks.addTrackToConversation.mockResolvedValue({
      track: { id: "track-new", providerId: "mock", modelId: "mock-success" },
      turns: [{ idx: 1, content: "Hi" }],
      created: true,
    });
    expect(
      (
        await sse(
          await addTrackPost(jsonRequest({ providerId: "mock", modelId: "mock-success", backfill: true }), {
            params: { id: "c1" },
          }),
        )
      ).map((event) => event.event),
    ).toEqual(expect.arrayContaining(["track-created", "backfill-delta", "backfill-done"]));
  });

  it("handles files and admin invitation routes", async () => {
    mocks.db.uploadedFile.findMany.mockResolvedValue([{ id: "f1", filename: "a.png" }]);
    expect((await json(await filesGet())).data).toEqual([{ id: "f1", filename: "a.png" }]);

    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect((await filesGet()).status).toBe(401);

    mocks.saveUploadedFile.mockResolvedValue({
      id: "f2",
      filename: "b.png",
      mimeType: "image/png",
      sizeBytes: 1,
      createdAt: new Date("2030-01-01"),
    });
    const form = new FormData();
    form.set("file", new File(["x"], "b.png", { type: "image/png" }));
    expect((await json(await filesPost(new Request("http://localhost", { method: "POST", body: form })))).success).toBe(
      true,
    );

    const emptyForm = new FormData();
    expect((await filesPost(new Request("http://localhost", { method: "POST", body: emptyForm }))).status).toBe(400);
    mocks.saveUploadedFile.mockRejectedValueOnce(new Error("Unsupported file type"));
    expect((await filesPost(new Request("http://localhost", { method: "POST", body: form }))).status).toBe(400);

    mocks.db.invitation.findMany.mockResolvedValue([{ id: "i1" }]);
    expect((await json(await invitationsGet())).data).toEqual([{ id: "i1" }]);
    mocks.createInvitation.mockResolvedValue({ code: "invite" });
    expect((await json(await invitationsPost(jsonRequest({})))).data).toEqual({ code: "invite" });

    mocks.requireAdmin.mockRejectedValueOnce(new AuthErrorMock("Admin access required", 403));
    expect((await invitationsGet()).status).toBe(403);
    expect((await invitationsPost(jsonRequest({ expiresAt: "not-a-date" }))).status).toBe(400);
  });

  it("covers SSE validation and error branches", async () => {
    expect((await comparePost(jsonRequest({ message: "", selections: [] }))).status).toBe(400);
    expect((await singlePost(jsonRequest({ message: "", providerId: "", modelId: "" }))).status).toBe(400);
    expect((await addTrackPost(jsonRequest({ providerId: "", modelId: "" }), { params: { id: "c1" } })).status).toBe(
      400,
    );

    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect(
      (
        await comparePost(
          jsonRequest({ message: "Hi", selections: [{ providerId: "mock", modelId: "mock-success" }] }),
        )
      ).status,
    ).toBe(401);

    mocks.createConversationWithTurn.mockResolvedValueOnce({
      conversationId: "c1",
      turnId: "t1",
      turnIdx: 1,
      tracks: [{ id: "track-bad", providerId: "mock", modelId: "mock-fail", label: null }],
    });
    mocks.streamTrackToCallbacks.mockRejectedValueOnce(new Error("single failed"));
    const singleEvents = await sse(
      await singlePost(jsonRequest({ message: "Hi", providerId: "mock", modelId: "mock-success" })),
    );
    expect(singleEvents.map((event) => event.event)).toContain("error");

    mocks.addTrackToConversation.mockResolvedValueOnce({
      track: { id: "track-new", providerId: "mock", modelId: "mock-success" },
      turns: [{ idx: 1, content: "Hi" }],
      created: true,
    });
    mocks.streamTrackToCallbacks.mockRejectedValueOnce(new Error("backfill failed"));
    const backfillEvents = await sse(
      await addTrackPost(jsonRequest({ providerId: "mock", modelId: "mock-success", backfill: true }), {
        params: { id: "c1" },
      }),
    );
    expect(backfillEvents.map((event) => event.event)).toContain("backfill-error");

    mocks.addTrackToConversation.mockResolvedValueOnce({
      track: { id: "track-new", providerId: "mock", modelId: "mock-success" },
      turns: [{ idx: 1, content: "Hi" }],
      created: true,
    });
    const noBackfillEvents = await sse(
      await addTrackPost(jsonRequest({ providerId: "mock", modelId: "mock-success", backfill: false }), {
        params: { id: "c1" },
      }),
    );
    expect(noBackfillEvents.map((event) => event.event)).toEqual(["track-created", "backfill-done"]);
  });

  it("covers route fallback error branches", async () => {
    mocks.login.mockRejectedValueOnce(new Error("database down"));
    expect((await loginPost(jsonRequest({ username: "user", password: "password123" }))).status).toBe(500);

    mocks.registerWithInvite.mockRejectedValueOnce(new Error("database down"));
    expect(
      (await registerPost(jsonRequest({ code: "invite-code", username: "new", password: "password123" }))).status,
    ).toBe(500);

    mocks.logout.mockRejectedValueOnce(new Error("database down"));
    expect((await logoutPost()).status).toBe(500);

    mocks.listApiKeys.mockRejectedValueOnce(new Error("database down"));
    expect((await keysGet()).status).toBe(500);

    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect(
      (await keyPatch(jsonRequest({ providerId: "mock", label: "Renamed" }), { params: { id: "k2" } })).status,
    ).toBe(401);

    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect((await keyDelete(new Request("http://localhost"), { params: { id: "k2" } })).status).toBe(401);

    mocks.db.conversation.findMany.mockRejectedValueOnce(new Error("database down"));
    expect((await conversationsGet()).status).toBe(500);

    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect(
      (
        await conversationsPost(
          jsonRequest({ message: "Hi", selections: [{ providerId: "mock", modelId: "mock-success" }] }),
        )
      ).status,
    ).toBe(401);

    mocks.requireUser.mockRejectedValueOnce(new AuthErrorMock("Authentication required", 401));
    expect((await conversationGet(new Request("http://localhost"), { params: { id: "c1" } })).status).toBe(401);

    mocks.db.conversation.findFirst.mockRejectedValueOnce(new Error("database down"));
    expect((await conversationGet(new Request("http://localhost"), { params: { id: "c1" } })).status).toBe(500);

    mocks.db.uploadedFile.findMany.mockRejectedValueOnce(new Error("database down"));
    expect((await filesGet()).status).toBe(500);

    mocks.db.invitation.findMany.mockRejectedValueOnce(new Error("database down"));
    expect((await invitationsGet()).status).toBe(500);

    mocks.createInvitation.mockRejectedValueOnce(new Error("database down"));
    expect((await invitationsPost(jsonRequest({}))).status).toBe(500);

    mocks.createConversationWithTurn.mockRejectedValueOnce(new Error("boom"));
    expect(
      (
        await comparePost(
          jsonRequest({ message: "Hi", selections: [{ providerId: "mock", modelId: "mock-success" }] }),
        )
      ).status,
    ).toBe(500);

    mocks.createConversationWithTurn.mockRejectedValueOnce(new Error("boom"));
    expect((await singlePost(jsonRequest({ message: "Hi", providerId: "mock", modelId: "mock-success" }))).status).toBe(
      500,
    );

    mocks.addTrackToConversation.mockRejectedValueOnce(new Error("boom"));
    expect(
      (await addTrackPost(jsonRequest({ providerId: "mock", modelId: "mock-success" }), { params: { id: "c1" } }))
        .status,
    ).toBe(500);
  });
});
