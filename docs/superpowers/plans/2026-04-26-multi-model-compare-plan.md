# Multi-Model Compare Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-hosted multi-model AI comparison web app — Next.js 14 + SQLite + Vercel AI SDK v4 — with parallel streaming to N user-selected models, shared-context multi-turn, history backfill, multimodal upload, KaTeX/Markdown rendering, unified web search tool, and Editorial visual style.

**Architecture:** Single Docker container running Next.js 14 App Router (full-stack). Vercel AI SDK v4 abstracts all LLM providers (OpenAI / Anthropic / Google / DeepSeek / OpenAI-compatible). SQLite via Prisma for persistence. SSE per model-track for streaming. Shared-context conversation model: one `ConversationTurn` per user input, fanned out to N `ConversationTrack` × `TrackMessage`.

**Tech Stack:** TypeScript, Next.js 14 App Router, React 18, Prisma + SQLite, Vercel AI SDK v4 (`ai@^4`), TailwindCSS, react-markdown + remark-math + rehype-katex + shiki, bcrypt, Vitest, Playwright, Tavily Search API, pino, Zod, Docker Compose.

> **AI SDK version note:** This plan and all code snippets target `ai@^4` and matching `@ai-sdk/openai|anthropic|google|deepseek` v1.x packages. The streamText `fullStream` part shape used in this plan is the v4 shape: `{ type: "text-delta", textDelta: "..." }`. If you upgrade to v5+ later, update the part-handling code accordingly. **Pin major versions in `package.json` when installing.**

**Spec:** `docs/superpowers/specs/2026-04-26-multi-model-compare-design.md`

---

## How to Read This Plan

- **Milestones (M0–M12)** group tasks by deliverable. Each milestone ends in a runnable, testable state — a natural commit/ship boundary.
- **Tasks** within a milestone are bite-sized. Each task lists exact files, exact code snippets, and exact commands.
- **TDD discipline**: the bespoke logic (crypto, message builder, provider resolver, backfill, web search tool) is written test-first. Scaffolding and visual styling tasks state acceptance criteria instead of unit tests, with Playwright visual regression covering UI.
- **Frequent commits**: every task ends with a `git commit`. Small, meaningful, conventional-format messages.
- **Coverage target**: 80% (per global rules). Vitest for unit + integration; Playwright for E2E + visual regression; an in-process **mock provider** for deterministic LLM tests.

## File Structure (Top-Level)

```
D:/idea-create/AI/
├── app/                              # Next.js App Router
│   ├── layout.tsx
│   ├── page.tsx                       # /  → redirect to recent or /new
│   ├── login/page.tsx
│   ├── new/page.tsx
│   ├── c/[conversationId]/page.tsx
│   ├── settings/
│   │   ├── keys/page.tsx
│   │   └── profile/page.tsx
│   ├── admin/page.tsx
│   └── api/
│       ├── auth/{login,logout,register-with-invite}/route.ts
│       ├── keys/[...]/route.ts
│       ├── upload/route.ts
│       ├── conversations/[...]/route.ts
│       ├── chat/[trackId]/{stream,regenerate,stop}/route.ts
│       └── admin/{invitations,users,settings}/route.ts
├── components/
│   ├── shell/                         # AppShell, Sidebar, Header
│   ├── conversation/                  # ConversationView, TurnList, ModelGrid
│   ├── card/                          # ModelCard, ModelLogo, CardActions, CardFooter
│   ├── markdown/                      # MarkdownRenderer (MD + KaTeX + shiki)
│   ├── composer/                      # Composer, AttachmentChips, FileUploadButton
│   ├── pickers/                       # ModelPicker, LayoutSwitcher, SystemPromptDrawer
│   └── ui/                            # buttons, inputs, dialogs (Editorial-styled primitives)
├── lib/
│   ├── auth.ts                        # session, login, register
│   ├── crypto.ts                      # AES-256-GCM encrypt/decrypt
│   ├── db.ts                          # Prisma client singleton
│   ├── providers.ts                   # resolveModel(): track → AI SDK LanguageModel
│   ├── provider-catalog.ts            # static catalog of built-in providers
│   ├── message-builder.ts             # build messages array for a track
│   ├── pricing.ts                     # token → $ estimation
│   ├── tools/web-search.ts            # Tavily-backed web_search tool
│   ├── stream-protocol.ts             # SSE event encoders/decoders
│   ├── rate-limit.ts                  # in-memory token bucket per user
│   └── logos.ts                       # logo path resolver
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── public/
│   └── logos/                         # built-in vendor SVGs (mono + color)
├── styles/
│   ├── globals.css                    # tokens (Editorial palette), base elements
│   └── theme.css                      # CSS variables for light/dark
├── data/                              # gitignored — runtime DB + uploads + logos + backups
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── scripts/
│   ├── create-admin.ts
│   └── backup.sh
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── tsconfig.json
├── next.config.mjs
├── tailwind.config.ts
├── vitest.config.ts
├── playwright.config.ts
└── package.json
```

---

# Milestone 0: Foundation (project skeleton + tooling)

**Goal:** A Next.js 14 app boots, Prisma + SQLite migrate, Vitest + Playwright run their respective hello-world tests, ESLint + Prettier + TypeScript strict pass, basic CI-ready scripts in place. End state: `pnpm dev` opens a placeholder page; `pnpm test` and `pnpm test:e2e` both green.

### Task 0.1: Initialize Next.js 14 project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `app/layout.tsx`, `app/page.tsx`, `.gitignore` (already exists, extend if needed)

- [ ] **Step 1: Create the project**

```bash
cd D:/idea-create/AI
pnpm dlx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --import-alias="@/*" --no-turbopack --use-pnpm
```

Accept defaults; confirm `--app` (App Router), `--no-turbopack` (we want stable webpack for v1).

- [ ] **Step 2: Verify boot**

```bash
pnpm dev
```

Expected: Output `Ready on http://localhost:3000`. Open it — should show Next.js placeholder. `Ctrl+C` to stop.

- [ ] **Step 3: Strict TS settings**

Edit `tsconfig.json` — ensure these are set under `compilerOptions`:

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "exactOptionalPropertyTypes": false
  }
}
```

- [ ] **Step 4: Replace placeholder home with minimal stub**

Edit `app/page.tsx`:

```tsx
export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center font-serif">
      <p className="text-2xl italic">Compare<span className="text-red-700">·</span></p>
    </main>
  );
}
```

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js 14 app router project"
```

### Task 0.2: Install runtime dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install runtime deps**

```bash
# Pin major versions to keep this plan's code snippets accurate.
pnpm add "ai@^4" "@ai-sdk/openai@^1" "@ai-sdk/anthropic@^1" "@ai-sdk/google@^1" "@ai-sdk/deepseek@^0.2"
pnpm add @prisma/client zod bcryptjs pino cookie sharp
pnpm add react-markdown remark-math rehype-katex katex shiki
pnpm add pdf-parse
```

- [ ] **Step 2: Install dev deps**

```bash
pnpm add -D prisma vitest @vitest/coverage-v8 jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom
pnpm add -D @playwright/test @axe-core/playwright
pnpm add -D @types/bcryptjs @types/cookie @types/pdf-parse
pnpm add -D msw tsx
pnpm add -D prettier eslint-config-prettier
```

- [ ] **Step 3: Install Playwright browsers**

```bash
pnpm exec playwright install --with-deps chromium
```

- [ ] **Step 4: Add scripts**

Edit `package.json` `scripts`:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "format": "prettier --write \"**/*.{ts,tsx,md,css,json}\"",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:cov": "vitest run --coverage",
    "test:e2e": "playwright test",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "prisma:deploy": "prisma migrate deploy"
  }
}
```

- [ ] **Step 5: Commit**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore: install runtime and dev dependencies"
```

### Task 0.3: Configure Vitest

**Files:**
- Create: `vitest.config.ts`, `tests/setup.ts`

- [ ] **Step 1: Create config**

`vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["lib/**/*.ts", "app/api/**/*.ts", "components/**/*.tsx"],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
```

`tests/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 2: Hello-world unit test**

`tests/unit/sanity.test.ts`:

```ts
import { describe, it, expect } from "vitest";
describe("vitest", () => {
  it("runs", () => { expect(1 + 1).toBe(2); });
});
```

- [ ] **Step 3: Run**

```bash
pnpm test
```

Expected: `1 passed`.

- [ ] **Step 4: Commit**

```bash
git add vitest.config.ts tests/
git commit -m "chore: configure vitest with coverage thresholds"
```

### Task 0.4: Configure Playwright

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/sanity.spec.ts`

- [ ] **Step 1: Config**

`playwright.config.ts`:

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: 0,
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry" },
  projects: [
    { name: "chromium-desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "chromium-tablet",  use: { ...devices["Desktop Chrome"], viewport: { width: 768,  height: 1024 } } },
    { name: "chromium-mobile",  use: { ...devices["Desktop Chrome"], viewport: { width: 375,  height: 812 } } },
  ],
  webServer: {
    command: "pnpm dev",
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
```

- [ ] **Step 2: Sanity E2E**

`tests/e2e/sanity.spec.ts`:

```ts
import { test, expect } from "@playwright/test";
test("home renders title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("text=Compare")).toBeVisible();
});
```

- [ ] **Step 3: Run**

```bash
pnpm test:e2e --project=chromium-desktop
```

Expected: `1 passed`.

- [ ] **Step 4: Commit**

```bash
git add playwright.config.ts tests/e2e/
git commit -m "chore: configure playwright with three breakpoints"
```

### Task 0.5: Initialize Prisma + SQLite

**Files:**
- Create: `prisma/schema.prisma`, `lib/db.ts`, `data/.gitkeep`
- Modify: `.env.example`, `.gitignore` (already lists `data/`)

- [ ] **Step 1: Prisma init**

```bash
pnpm dlx prisma init --datasource-provider sqlite
```

This creates `prisma/schema.prisma` and `.env`.

- [ ] **Step 2: Set DATABASE_URL**

In `.env`:

```
DATABASE_URL=file:./data/data.db
```

Create `.env.example` with the same plus other vars (filled later):

```
DATABASE_URL=file:./data/data.db
APP_SECRET=
SESSION_SECRET=
TAVILY_API_KEY=
ADMIN_USERNAMES=
NEXT_PUBLIC_APP_NAME=Compare
```

- [ ] **Step 3: First model — User**

Replace `prisma/schema.prisma` model section with just `User` for now (the rest comes in M1):

```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "sqlite"; url = env("DATABASE_URL") }

model User {
  id           String   @id @default(cuid())
  username     String   @unique
  passwordHash String
  displayName  String?
  isAdmin      Boolean  @default(false)
  createdAt    DateTime @default(now())
}
```

- [ ] **Step 4: Migrate**

```bash
mkdir -p data
pnpm prisma:migrate -- --name init
```

Expected: `data/data.db` created, `prisma/migrations/<ts>_init/` created.

- [ ] **Step 5: DB client singleton**

`lib/db.ts`:

```ts
import { PrismaClient } from "@prisma/client";
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const db = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
```

- [ ] **Step 6: Commit**

```bash
git add prisma/ lib/db.ts .env.example data/.gitkeep
git commit -m "feat: init prisma + sqlite with User model"
```

### Task 0.6: Wire Prettier + extend ESLint

**Files:**
- Create: `.prettierrc`, `.prettierignore`
- Modify: `.eslintrc.json` (created by Next)

- [ ] **Step 1: Prettier config**

`.prettierrc`:

```json
{ "semi": true, "singleQuote": false, "trailingComma": "all", "printWidth": 100 }
```

`.prettierignore`:

```
.next/
node_modules/
data/
prisma/migrations/
public/logos/
```

- [ ] **Step 2: Extend ESLint**

`.eslintrc.json`:

```json
{
  "extends": ["next/core-web-vitals", "prettier"],
  "rules": { "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }] }
}
```

- [ ] **Step 3: Format the codebase**

```bash
pnpm format
pnpm lint
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add .prettierrc .prettierignore .eslintrc.json
git commit -m "chore: add prettier and tighten eslint"
```

---

# Milestone 1: Auth & API Keys

**Goal:** Owner registers via env-bootstrap, can log in, manage encrypted API keys (CRUD), and a single password-protected page renders. End state: a logged-in user can save an OpenAI key (encrypted), view it masked, edit base URL, delete it.

### Task 1.1: AES-256-GCM crypto module (TDD)

**Files:**
- Create: `lib/crypto.ts`, `tests/unit/crypto.test.ts`

- [ ] **Step 1: Write failing tests**

`tests/unit/crypto.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";

beforeAll(() => {
  process.env.APP_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcd";
});

describe("crypto", () => {
  it("round-trips plaintext", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const cipher = encrypt("sk-test-1234567890");
    expect(cipher).not.toContain("sk-test");
    expect(decrypt(cipher)).toBe("sk-test-1234567890");
  });
  it("produces different ciphertexts for same plaintext (random IV)", async () => {
    const { encrypt } = await import("@/lib/crypto");
    expect(encrypt("same")).not.toBe(encrypt("same"));
  });
  it("rejects tampered ciphertext", async () => {
    const { encrypt, decrypt } = await import("@/lib/crypto");
    const c = encrypt("hello");
    const buf = Buffer.from(c, "base64");
    buf[buf.length - 1] ^= 0x01;
    expect(() => decrypt(buf.toString("base64"))).toThrow();
  });
  it("throws if APP_SECRET missing", async () => {
    const orig = process.env.APP_SECRET;
    delete process.env.APP_SECRET;
    const { encrypt } = await import("@/lib/crypto?missing");
    expect(() => encrypt("x")).toThrow(/APP_SECRET/);
    process.env.APP_SECRET = orig;
  });
});
```

- [ ] **Step 2: Run, expect fail**

```bash
pnpm test tests/unit/crypto.test.ts
```

Expected: All 4 fail (module doesn't exist).

- [ ] **Step 3: Implement**

`lib/crypto.ts`:

```ts
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const SALT = "compare-v1-salt";

function deriveKey(): Buffer {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("APP_SECRET must be set and at least 32 chars");
  }
  return scryptSync(secret, SALT, 32);
}

export function encrypt(plain: string): string {
  const key = deriveKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]).toString("base64");
}

export function decrypt(b64: string): string {
  const key = deriveKey();
  const buf = Buffer.from(b64, "base64");
  if (buf.length < 28) throw new Error("ciphertext too short");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ct = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}
```

- [ ] **Step 4: Verify pass**

```bash
pnpm test tests/unit/crypto.test.ts
```

Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add lib/crypto.ts tests/unit/crypto.test.ts
git commit -m "feat(crypto): add AES-256-GCM helpers with APP_SECRET-derived key"
```

### Task 1.2: Extend Prisma schema with auth + key tables

**Files:**
- Modify: `prisma/schema.prisma`
- Create: migration via `prisma migrate dev`

- [ ] **Step 1: Add models**

Append to `prisma/schema.prisma`:

```prisma
model Invitation {
  id        String    @id @default(cuid())
  code      String    @unique
  createdBy String
  usedBy    String?
  expiresAt DateTime?
  createdAt DateTime  @default(now())
}

model Session {
  id        String   @id @default(cuid())
  userId    String
  expiresAt DateTime
  createdAt DateTime @default(now())
  @@index([userId])
}

model ApiKey {
  id           String   @id @default(cuid())
  userId       String
  providerId   String
  label        String
  encryptedKey String
  baseUrl      String?
  logoPath     String?
  capabilities String?
  createdAt    DateTime @default(now())
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}
```

Add to `User`:
```prisma
  apiKeys      ApiKey[]
```

- [ ] **Step 2: Migrate**

```bash
pnpm prisma:migrate -- --name auth_and_keys
```

- [ ] **Step 3: Commit**

```bash
git add prisma/
git commit -m "feat(db): add Invitation, Session, ApiKey models"
```

### Task 1.3: Auth helpers (TDD)

**Files:**
- Create: `lib/auth.ts`, `tests/integration/auth.test.ts`

- [ ] **Step 1: Set up test DB harness**

Create `tests/helpers/db.ts`:

```ts
import { PrismaClient } from "@prisma/client";
import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

export async function setupTestDb(): Promise<PrismaClient> {
  const dbPath = join(process.cwd(), "data", `test-${process.pid}.db`);
  process.env.DATABASE_URL = `file:${dbPath}`;
  rmSync(dbPath, { force: true });
  mkdirSync(join(process.cwd(), "data"), { recursive: true });
  execSync("pnpm prisma migrate deploy", { stdio: "inherit", env: process.env });
  const db = new PrismaClient();
  return db;
}
```

- [ ] **Step 2: Write failing tests**

`tests/integration/auth.test.ts`:

```ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupTestDb } from "../helpers/db";
import type { PrismaClient } from "@prisma/client";

let db: PrismaClient;
beforeAll(async () => {
  process.env.APP_SECRET = "0".repeat(64);
  process.env.SESSION_SECRET = "1".repeat(64);
  db = await setupTestDb();
});
afterAll(async () => { await db.$disconnect(); });

describe("auth", () => {
  it("registers with valid invite", async () => {
    const { createInvitation, registerWithInvite } = await import("@/lib/auth");
    const inv = await createInvitation("system", null);
    const user = await registerWithInvite(inv.code, "alice", "P@ssw0rd!");
    expect(user.username).toBe("alice");
    expect(user.passwordHash).not.toBe("P@ssw0rd!");
  });
  it("rejects re-use of invitation", async () => {
    const { createInvitation, registerWithInvite } = await import("@/lib/auth");
    const inv = await createInvitation("system", null);
    await registerWithInvite(inv.code, "bob", "P@ssw0rd!");
    await expect(registerWithInvite(inv.code, "carol", "P@ssw0rd!")).rejects.toThrow(/used/i);
  });
  it("login then session lookup", async () => {
    const { createInvitation, registerWithInvite, login, getSessionUser } = await import("@/lib/auth");
    const inv = await createInvitation("system", null);
    await registerWithInvite(inv.code, "dave", "P@ssw0rd!");
    const sessionId = await login("dave", "P@ssw0rd!");
    expect(sessionId).toBeTruthy();
    const user = await getSessionUser(sessionId!);
    expect(user?.username).toBe("dave");
  });
  it("rejects bad password", async () => {
    const { login } = await import("@/lib/auth");
    expect(await login("dave", "wrong")).toBeNull();
  });
});
```

- [ ] **Step 3: Run, expect fail**

```bash
pnpm test tests/integration/auth.test.ts
```

- [ ] **Step 4: Implement**

`lib/auth.ts`:

```ts
import bcrypt from "bcryptjs";
import { db } from "./db";
import { randomBytes } from "node:crypto";

export async function createInvitation(createdBy: string, expiresAt: Date | null) {
  return db.invitation.create({
    data: {
      code: randomBytes(4).toString("hex").toUpperCase(),
      createdBy,
      expiresAt,
    },
  });
}

export async function registerWithInvite(code: string, username: string, password: string) {
  const inv = await db.invitation.findUnique({ where: { code } });
  if (!inv) throw new Error("invitation not found");
  if (inv.usedBy) throw new Error("invitation already used");
  if (inv.expiresAt && inv.expiresAt < new Date()) throw new Error("invitation expired");
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await db.user.create({ data: { username, passwordHash } });
  await db.invitation.update({ where: { id: inv.id }, data: { usedBy: user.id } });
  return user;
}

export async function login(username: string, password: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { username } });
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return null;
  const session = await db.session.create({
    data: {
      userId: user.id,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
  return session.id;
}

export async function getSessionUser(sessionId: string) {
  const session = await db.session.findUnique({ where: { id: sessionId } });
  if (!session) return null;
  if (session.expiresAt < new Date()) return null;
  return db.user.findUnique({ where: { id: session.userId } });
}

export async function logout(sessionId: string) {
  await db.session.deleteMany({ where: { id: sessionId } });
}
```

- [ ] **Step 5: Verify**

```bash
pnpm test tests/integration/auth.test.ts
```

Expected: 4 passed.

- [ ] **Step 6: Commit**

```bash
git add lib/auth.ts tests/integration/auth.test.ts tests/helpers/
git commit -m "feat(auth): invitation registration, login, session helpers"
```

### Task 1.4: Session cookie middleware

**Files:**
- Create: `middleware.ts`
- Create: `lib/session-cookie.ts`

- [ ] **Step 1: Cookie helpers**

`lib/session-cookie.ts`:

```ts
import { cookies } from "next/headers";

const COOKIE_NAME = "cmpr_session";

export async function setSessionCookie(sessionId: string) {
  cookies().set(COOKIE_NAME, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  cookies().delete(COOKIE_NAME);
}

export async function readSessionCookie() {
  return cookies().get(COOKIE_NAME)?.value ?? null;
}
```

- [ ] **Step 2: Middleware**

`middleware.ts`:

```ts
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/register-with-invite", "/_next", "/logos", "/favicon.ico"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }
  const session = req.cookies.get("cmpr_session")?.value;
  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|favicon.ico|logos).*)"],
};
```

- [ ] **Step 3: Commit**

```bash
git add middleware.ts lib/session-cookie.ts
git commit -m "feat(auth): session cookie + middleware redirect"
```

### Task 1.5: Login page + API routes

**Files:**
- Create: `app/login/page.tsx`, `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `app/api/auth/register-with-invite/route.ts`

- [ ] **Step 1: Login API route**

`app/api/auth/login/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { login } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session-cookie";

const Body = z.object({ username: z.string().min(1), password: z.string().min(1) });

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const sid = await login(parsed.data.username, parsed.data.password);
  if (!sid) return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  await setSessionCookie(sid);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Logout + register routes**

`app/api/auth/logout/route.ts`:

```ts
import { NextResponse } from "next/server";
import { logout } from "@/lib/auth";
import { clearSessionCookie, readSessionCookie } from "@/lib/session-cookie";

export async function POST() {
  const sid = await readSessionCookie();
  if (sid) await logout(sid);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
```

`app/api/auth/register-with-invite/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { registerWithInvite, login } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session-cookie";

const Body = z.object({
  code: z.string().min(1),
  username: z.string().regex(/^[a-zA-Z0-9_-]{3,30}$/),
  password: z.string().min(8),
});

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    await registerWithInvite(parsed.data.code, parsed.data.username, parsed.data.password);
    const sid = await login(parsed.data.username, parsed.data.password);
    if (sid) await setSessionCookie(sid);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
```

- [ ] **Step 3: Login page UI**

`app/login/page.tsx`:

```tsx
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const url = mode === "login" ? "/api/auth/login" : "/api/auth/register-with-invite";
    const body = mode === "login" ? { username, password } : { code, username, password };
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) router.push("/");
    else setError((await res.json()).error ?? "error");
  }

  return (
    <main className="min-h-screen flex items-center justify-center font-serif p-6 bg-[#faf8f3]">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 bg-white p-8 border border-[#e8e4dc]">
        <h1 className="text-3xl italic">Compare<span className="text-[#c85a3f]">·</span></h1>
        {mode === "register" && (
          <input className="w-full border p-2" placeholder="邀请码" value={code} onChange={(e) => setCode(e.target.value)} required />
        )}
        <input className="w-full border p-2" placeholder="用户名" value={username} onChange={(e) => setUsername(e.target.value)} required />
        <input className="w-full border p-2" type="password" placeholder="密码" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-red-700 text-sm">{error}</p>}
        <button type="submit" className="w-full bg-black text-white p-2">{mode === "login" ? "登录" : "注册"}</button>
        <button type="button" className="text-sm text-gray-600 underline" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "我有邀请码 →" : "已有账号？登录"}
        </button>
      </form>
    </main>
  );
}
```

- [ ] **Step 4: Manual smoke test**

```bash
pnpm dev
```

Run `scripts/create-admin.ts` first (next task), or temporarily seed via `node -e`. For now, verify `/login` page renders.

- [ ] **Step 5: Commit**

```bash
git add app/login app/api/auth
git commit -m "feat(auth): login/register/logout API + login page"
```

### Task 1.6: Admin bootstrap script

**Files:**
- Create: `scripts/create-admin.ts`

- [ ] **Step 1: Script**

`scripts/create-admin.ts`:

```ts
import { db } from "../lib/db";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

async function main() {
  const username = process.env.ADMIN_USERNAME ?? "admin";
  const password = process.env.ADMIN_PASSWORD ?? randomBytes(12).toString("base64url");
  const existing = await db.user.findUnique({ where: { username } });
  if (existing) {
    console.log(`Admin '${username}' already exists.`);
    return;
  }
  const passwordHash = await bcrypt.hash(password, 10);
  await db.user.create({ data: { username, passwordHash, isAdmin: true } });
  console.log(`Created admin '${username}' with password: ${password}`);
}

main().finally(() => db.$disconnect());
```

- [ ] **Step 2: Run it**

```bash
pnpm tsx scripts/create-admin.ts
```

Expected: prints generated credentials.

- [ ] **Step 3: Smoke E2E test for login**

`tests/e2e/auth.spec.ts`:

```ts
import { test, expect } from "@playwright/test";

test("login redirects to home", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[placeholder="用户名"]', process.env.ADMIN_USERNAME ?? "admin");
  await page.fill('input[type="password"]', process.env.E2E_ADMIN_PASSWORD ?? "");
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL("/");
});
```

(For now this test requires manual env setup; in M11 we'll automate seeding.)

- [ ] **Step 4: Commit**

```bash
git add scripts/create-admin.ts tests/e2e/auth.spec.ts
git commit -m "chore: add admin bootstrap script and login e2e"
```

### Task 1.7: API key CRUD with encryption (TDD)

**Files:**
- Create: `app/api/keys/route.ts`, `app/api/keys/[id]/route.ts`
- Create: `tests/integration/keys-api.test.ts`

- [ ] **Step 1: Failing tests**

```ts
// tests/integration/keys-api.test.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { setupTestDb } from "../helpers/db";
import { encrypt, decrypt } from "@/lib/crypto";

beforeAll(async () => {
  process.env.APP_SECRET = "0".repeat(64);
  await setupTestDb();
});

describe("keys CRUD (lib level)", () => {
  it("creates and round-trips encrypted key", async () => {
    const { createApiKey, getApiKey } = await import("@/lib/keys");
    const key = await createApiKey("user-1", { providerId: "openai", label: "L", apiKey: "sk-real-xxx" });
    expect(key.encryptedKey).not.toContain("sk-real");
    const found = await getApiKey(key.id);
    expect(decrypt(found!.encryptedKey)).toBe("sk-real-xxx");
  });
  it("updates baseUrl and logoPath", async () => {
    const { createApiKey, updateApiKey } = await import("@/lib/keys");
    const k = await createApiKey("user-2", { providerId: "minimax", label: "MM", apiKey: "x" });
    const u = await updateApiKey(k.id, { baseUrl: "https://api.minimaxi.com/v1/coding" });
    expect(u.baseUrl).toBe("https://api.minimaxi.com/v1/coding");
    const restored = await updateApiKey(k.id, { baseUrl: null });
    expect(restored.baseUrl).toBeNull();
  });
});
```

- [ ] **Step 2: Implement `lib/keys.ts`**

```ts
import { db } from "./db";
import { encrypt } from "./crypto";

export async function createApiKey(userId: string, input: {
  providerId: string; label: string; apiKey: string; baseUrl?: string | null; capabilities?: string | null;
}) {
  return db.apiKey.create({
    data: {
      userId,
      providerId: input.providerId,
      label: input.label,
      encryptedKey: encrypt(input.apiKey),
      baseUrl: input.baseUrl ?? null,
      capabilities: input.capabilities ?? null,
    },
  });
}
export async function getApiKey(id: string) { return db.apiKey.findUnique({ where: { id } }); }
export async function listApiKeys(userId: string) {
  const keys = await db.apiKey.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
  return keys.map((k) => ({ ...k, encryptedKey: undefined }));
}
export async function updateApiKey(id: string, patch: Partial<{ label: string; baseUrl: string | null; logoPath: string | null; capabilities: string | null; apiKey: string }>) {
  const data: Record<string, unknown> = { ...patch };
  if (patch.apiKey) { data.encryptedKey = encrypt(patch.apiKey); delete (data as { apiKey?: string }).apiKey; }
  return db.apiKey.update({ where: { id }, data });
}
export async function deleteApiKey(id: string) { return db.apiKey.delete({ where: { id } }); }
```

- [ ] **Step 3: Verify lib tests pass**

```bash
pnpm test tests/integration/keys-api.test.ts
```

- [ ] **Step 4: HTTP route**

`app/api/keys/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSessionCookie } from "@/lib/session-cookie";
import { getSessionUser } from "@/lib/auth";
import { createApiKey, listApiKeys } from "@/lib/keys";

async function getUser() {
  const sid = await readSessionCookie();
  if (!sid) return null;
  return getSessionUser(sid);
}

const CreateBody = z.object({
  providerId: z.string(),
  label: z.string().min(1).max(50),
  apiKey: z.string().min(1),
  baseUrl: z.string().url().nullable().optional(),
  capabilities: z.string().nullable().optional(),
});

export async function GET() {
  const user = await getUser(); if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });
  return NextResponse.json(await listApiKeys(user.id));
}
export async function POST(req: NextRequest) {
  const user = await getUser(); if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });
  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const k = await createApiKey(user.id, parsed.data);
  return NextResponse.json({ id: k.id });
}
```

`app/api/keys/[id]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readSessionCookie } from "@/lib/session-cookie";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { updateApiKey, deleteApiKey } from "@/lib/keys";

async function getUserOrUnauth() {
  const sid = await readSessionCookie();
  const user = sid ? await getSessionUser(sid) : null;
  return user;
}

const PatchBody = z.object({
  label: z.string().optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().nullable().optional(),
  logoPath: z.string().nullable().optional(),
  capabilities: z.string().nullable().optional(),
});

async function ownership(userId: string, id: string) {
  const k = await db.apiKey.findUnique({ where: { id } });
  return k && k.userId === userId ? k : null;
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getUserOrUnauth(); if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });
  if (!(await ownership(user.id, params.id))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = PatchBody.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const u = await updateApiKey(params.id, parsed.data);
  return NextResponse.json({ ok: true, id: u.id });
}
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getUserOrUnauth(); if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });
  if (!(await ownership(user.id, params.id))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await deleteApiKey(params.id);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 5: Commit**

```bash
git add lib/keys.ts app/api/keys tests/integration/keys-api.test.ts
git commit -m "feat(keys): API key CRUD with AES-encrypted storage"
```

### Task 1.8: Settings → keys page UI (minimal — Editorial polish in M9)

**Files:**
- Create: `app/settings/keys/page.tsx`

- [ ] **Step 1: Page (functional, unstyled-ish)**

```tsx
"use client";
import { useEffect, useState } from "react";

type ApiKey = { id: string; providerId: string; label: string; baseUrl: string | null; createdAt: string };

export default function KeysPage() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [form, setForm] = useState({ providerId: "openai", label: "", apiKey: "", baseUrl: "" });

  async function refresh() {
    const r = await fetch("/api/keys"); setKeys(await r.json());
  }
  useEffect(() => { refresh(); }, []);

  async function add() {
    await fetch("/api/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, baseUrl: form.baseUrl || null }) });
    setForm({ providerId: "openai", label: "", apiKey: "", baseUrl: "" });
    refresh();
  }
  async function remove(id: string) {
    if (confirm("删除这个 key？")) { await fetch(`/api/keys/${id}`, { method: "DELETE" }); refresh(); }
  }

  return (
    <main className="p-8 max-w-3xl mx-auto font-serif">
      <h1 className="text-2xl mb-6">API Keys</h1>
      <ul className="space-y-2 mb-8">
        {keys.map((k) => (
          <li key={k.id} className="border p-3 flex justify-between">
            <span>{k.label} <span className="text-gray-500">({k.providerId})</span></span>
            <button onClick={() => remove(k.id)} className="text-red-700">删除</button>
          </li>
        ))}
      </ul>
      <h2 className="text-xl mb-3">添加</h2>
      <div className="space-y-2">
        <select value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value })} className="border p-2 w-full">
          <option value="openai">OpenAI</option><option value="anthropic">Anthropic</option>
          <option value="google">Google</option><option value="deepseek">DeepSeek</option>
          <option value="custom">Custom (OpenAI compatible)</option>
        </select>
        <input className="border p-2 w-full" placeholder="label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        <input className="border p-2 w-full" type="password" placeholder="api key" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
        <input className="border p-2 w-full" placeholder="base URL (可选)" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
        <button onClick={add} className="bg-black text-white px-4 py-2">保存</button>
      </div>
    </main>
  );
}
```

- [ ] **Step 2: Manual test**

Login → navigate to `/settings/keys` → add a key → verify list updates → delete.

- [ ] **Step 3: Commit**

```bash
git add app/settings/keys
git commit -m "feat(keys): minimal settings page for key CRUD"
```

---

# Milestone 2: Single-Model Chat (foundation of streaming)

**Goal:** From a logged-in session, create a one-off conversation with one OpenAI model, send a question, see a streaming response. No compare yet, no multi-turn UI polish, no markdown — just plumbing the SSE → DB → UI loop.

### Task 2.1: Extend Prisma with Conversation, Track, Turn, TrackMessage

**Files:** Modify `prisma/schema.prisma`

- [ ] **Step 1: Append models**

```prisma
model Conversation {
  id              String   @id @default(cuid())
  userId          String
  title           String   @default("新会话")
  systemPrompt    String?  @default("")
  enableWebSearch Boolean  @default(false)
  layoutMode      String   @default("columns")
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  tracks          ConversationTrack[]
  turns           ConversationTurn[]
  @@index([userId, updatedAt])
}

model ConversationTrack {
  id             String   @id @default(cuid())
  conversationId String
  providerId     String
  modelName      String
  apiKeyId       String?
  temperature    Float?
  maxTokens      Int?
  topP           Float?
  colorHue       Int      @default(0)
  orderIdx       Int      @default(0)
  createdAt      DateTime @default(now())
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  messages       TrackMessage[]
  @@index([conversationId])
}

model ConversationTurn {
  id             String   @id @default(cuid())
  conversationId String
  idx            Int
  content        String
  attachmentIds  String   @default("[]")
  createdAt      DateTime @default(now())
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  @@unique([conversationId, idx])
}

model TrackMessage {
  id              String   @id @default(cuid())
  trackId         String
  turnIdx         Int
  status          String   @default("pending")
  content         String   @default("")
  startedAt       DateTime?
  firstTokenAt    DateTime?
  finishedAt      DateTime?
  promptTokens    Int?
  completionTokens Int?
  errorMessage    String?
  toolCalls       String?
  track           ConversationTrack @relation(fields: [trackId], references: [id], onDelete: Cascade)
  @@unique([trackId, turnIdx])
  @@index([trackId])
}
```

Add to `User`:

```prisma
  conversations Conversation[]
```

- [ ] **Step 2: Migrate**

```bash
pnpm prisma:migrate -- --name conversations
```

- [ ] **Step 3: Commit**

```bash
git add prisma/
git commit -m "feat(db): conversation, track, turn, message tables"
```

### Task 2.2: Provider catalog (static)

**Files:** Create `lib/provider-catalog.ts`, `tests/unit/provider-catalog.test.ts`

- [ ] **Step 1: Failing test**

```ts
// tests/unit/provider-catalog.test.ts
import { describe, it, expect } from "vitest";
import { getProvider, getModel, listBuiltInProviders } from "@/lib/provider-catalog";

describe("provider catalog", () => {
  it("lists at least 4 providers", () => { expect(listBuiltInProviders().length).toBeGreaterThanOrEqual(4); });
  it("looks up gpt-4o", () => {
    const p = getProvider("openai")!;
    const m = getModel("openai", "gpt-4o");
    expect(m?.label).toBe("GPT-4o");
    expect(p.defaultBaseUrl).toContain("openai.com");
  });
  it("returns null for unknown", () => { expect(getProvider("nope")).toBeNull(); });
});
```

- [ ] **Step 2: Implement**

```ts
// lib/provider-catalog.ts
export type ModelInfo = {
  name: string;
  label: string;
  vision: boolean;
  tools: boolean;
  pricing: { in: number; out: number }; // $/M tokens
};

export type ProviderInfo = {
  id: string;
  name: string;
  defaultBaseUrl: string;
  logoPath: string;
  keyHint: string;
  alternativeEndpoints?: { label: string; url: string }[];
  models: ModelInfo[];
};

const CATALOG: ProviderInfo[] = [
  {
    id: "openai", name: "OpenAI", defaultBaseUrl: "https://api.openai.com/v1",
    logoPath: "/logos/openai.svg", keyHint: "sk-...",
    models: [
      { name: "gpt-4o", label: "GPT-4o", vision: true, tools: true, pricing: { in: 2.5, out: 10 } },
      { name: "gpt-4o-mini", label: "GPT-4o mini", vision: true, tools: true, pricing: { in: 0.15, out: 0.6 } },
      { name: "o1-mini", label: "o1 mini", vision: false, tools: false, pricing: { in: 3, out: 12 } },
    ],
  },
  {
    id: "anthropic", name: "Anthropic", defaultBaseUrl: "https://api.anthropic.com",
    logoPath: "/logos/anthropic.svg", keyHint: "sk-ant-...",
    models: [
      { name: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet", vision: true, tools: true, pricing: { in: 3, out: 15 } },
      { name: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku", vision: false, tools: true, pricing: { in: 0.8, out: 4 } },
    ],
  },
  {
    id: "google", name: "Google", defaultBaseUrl: "https://generativelanguage.googleapis.com",
    logoPath: "/logos/google.svg", keyHint: "AIza...",
    models: [
      { name: "gemini-2.0-flash-exp", label: "Gemini 2.0 Flash", vision: true, tools: true, pricing: { in: 0, out: 0 } },
      { name: "gemini-1.5-pro", label: "Gemini 1.5 Pro", vision: true, tools: true, pricing: { in: 1.25, out: 5 } },
    ],
  },
  {
    id: "deepseek", name: "DeepSeek", defaultBaseUrl: "https://api.deepseek.com",
    logoPath: "/logos/deepseek.svg", keyHint: "sk-...",
    models: [
      { name: "deepseek-chat", label: "DeepSeek V3", vision: false, tools: true, pricing: { in: 0.27, out: 1.1 } },
      { name: "deepseek-reasoner", label: "DeepSeek R1", vision: false, tools: false, pricing: { in: 0.55, out: 2.19 } },
    ],
  },
  {
    id: "minimax", name: "MiniMax", defaultBaseUrl: "https://api.minimaxi.com/v1",
    logoPath: "/logos/minimax.svg", keyHint: "...",
    alternativeEndpoints: [{ label: "MiniMax 标准", url: "https://api.minimaxi.com/v1" }],
    models: [{ name: "abab6.5s-chat", label: "abab6.5s", vision: false, tools: true, pricing: { in: 1, out: 1 } }],
  },
  {
    id: "moonshot", name: "Moonshot (Kimi)", defaultBaseUrl: "https://api.moonshot.cn/v1",
    logoPath: "/logos/moonshot.svg", keyHint: "sk-...",
    models: [
      { name: "moonshot-v1-8k", label: "Kimi 8k", vision: false, tools: true, pricing: { in: 1.65, out: 1.65 } },
      { name: "moonshot-v1-32k", label: "Kimi 32k", vision: false, tools: true, pricing: { in: 3.3, out: 3.3 } },
    ],
  },
  {
    id: "zhipu", name: "智谱 GLM", defaultBaseUrl: "https://open.bigmodel.cn/api/paas/v4",
    logoPath: "/logos/zhipu.svg", keyHint: "...",
    models: [{ name: "glm-4-plus", label: "GLM-4 Plus", vision: true, tools: true, pricing: { in: 7, out: 7 } }],
  },
  // alibaba / baichuan / 01ai / bytedance can be added similarly
];

export function listBuiltInProviders(): ProviderInfo[] { return CATALOG; }
export function getProvider(id: string): ProviderInfo | null {
  return CATALOG.find((p) => p.id === id) ?? null;
}
export function getModel(providerId: string, modelName: string): ModelInfo | null {
  return getProvider(providerId)?.models.find((m) => m.name === modelName) ?? null;
}
```

- [ ] **Step 3: Verify**

```bash
pnpm test tests/unit/provider-catalog.test.ts
```

- [ ] **Step 4: Commit**

```bash
git add lib/provider-catalog.ts tests/unit/provider-catalog.test.ts
git commit -m "feat(catalog): static built-in provider catalog"
```

### Task 2.3: Provider resolver (TDD)

**Files:** Create `lib/providers.ts`, `tests/unit/providers.test.ts`

- [ ] **Step 1: Failing test**

```ts
// tests/unit/providers.test.ts
import { describe, it, expect, vi } from "vitest";

vi.mock("@ai-sdk/openai", () => ({
  createOpenAI: vi.fn(({ apiKey, baseURL }) => (model: string) => ({ providerId: "openai", model, apiKey, baseURL })),
}));
vi.mock("@ai-sdk/anthropic", () => ({
  createAnthropic: vi.fn(({ apiKey, baseURL }) => (model: string) => ({ providerId: "anthropic", model, apiKey, baseURL })),
}));
vi.mock("@ai-sdk/google", () => ({
  createGoogleGenerativeAI: vi.fn(({ apiKey, baseURL }) => (model: string) => ({ providerId: "google", model, apiKey, baseURL })),
}));
vi.mock("@ai-sdk/deepseek", () => ({
  createDeepSeek: vi.fn(({ apiKey, baseURL }) => (model: string) => ({ providerId: "deepseek", model, apiKey, baseURL })),
}));

describe("resolveModel", () => {
  it("uses catalog default baseUrl when track.baseUrl is null", async () => {
    const { resolveModel } = await import("@/lib/providers");
    const m = resolveModel({ providerId: "openai", modelName: "gpt-4o", apiKey: { baseUrl: null } } as any, "sk-x");
    expect((m as any).baseURL).toContain("openai.com");
  });
  it("respects track.apiKey.baseUrl override", async () => {
    const { resolveModel } = await import("@/lib/providers");
    const m = resolveModel({ providerId: "openai", modelName: "gpt-4o", apiKey: { baseUrl: "https://proxy.example.com/v1" } } as any, "sk");
    expect((m as any).baseURL).toBe("https://proxy.example.com/v1");
  });
  it("falls through to OpenAI-compatible for custom-* providers", async () => {
    const { resolveModel } = await import("@/lib/providers");
    const m = resolveModel({ providerId: "custom-abc", modelName: "qwen", apiKey: { baseUrl: "http://localhost:11434/v1" } } as any, "x");
    expect((m as any).providerId).toBe("openai");
  });
});
```

- [ ] **Step 2: Implement**

```ts
// lib/providers.ts
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { getProvider } from "./provider-catalog";

type TrackLike = {
  providerId: string;
  modelName: string;
  apiKey: { baseUrl: string | null } | null;
};

export function resolveModel(track: TrackLike, decryptedKey: string) {
  const baseUrl = track.apiKey?.baseUrl ?? getProvider(track.providerId)?.defaultBaseUrl;
  switch (track.providerId) {
    case "openai":    return createOpenAI({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    case "anthropic": return createAnthropic({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    case "google":    return createGoogleGenerativeAI({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    case "deepseek":  return createDeepSeek({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    default: // OpenAI-compatible for custom-* / minimax / moonshot / zhipu / etc.
      return createOpenAI({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
  }
}
```

- [ ] **Step 3: Verify**

```bash
pnpm test tests/unit/providers.test.ts
```

- [ ] **Step 4: Commit**

```bash
git add lib/providers.ts tests/unit/providers.test.ts
git commit -m "feat(providers): resolveModel using AI SDK with baseUrl override"
```

### Task 2.4: Message builder (TDD)

**Files:** Create `lib/message-builder.ts`, `tests/unit/message-builder.test.ts`

- [ ] **Step 1: Failing test**

```ts
// tests/unit/message-builder.test.ts
import { describe, it, expect } from "vitest";
import { buildMessages } from "@/lib/message-builder";

describe("buildMessages", () => {
  it("includes system prompt + user turns + this track's prior responses", () => {
    const msgs = buildMessages({
      systemPrompt: "Act as math tutor",
      turns: [
        { idx: 0, content: "Q1", attachmentIds: [] },
        { idx: 1, content: "Q2", attachmentIds: [] },
      ],
      myTrackMessages: [
        { turnIdx: 0, status: "done", content: "A1" },
        { turnIdx: 1, status: "pending", content: "" },
      ],
      currentTurnIdx: 1,
    });
    expect(msgs[0].role).toBe("system");
    expect(msgs[1]).toEqual({ role: "user", content: "Q1" });
    expect(msgs[2]).toEqual({ role: "assistant", content: "A1" });
    expect(msgs[3]).toEqual({ role: "user", content: "Q2" });
    expect(msgs).toHaveLength(4);
  });
  it("omits empty system prompt", () => {
    const msgs = buildMessages({ systemPrompt: "", turns: [{ idx: 0, content: "hi", attachmentIds: [] }], myTrackMessages: [], currentTurnIdx: 0 });
    expect(msgs[0].role).toBe("user");
  });
  it("skips pending/skipped/error assistant messages", () => {
    const msgs = buildMessages({
      systemPrompt: "",
      turns: [
        { idx: 0, content: "Q1", attachmentIds: [] },
        { idx: 1, content: "Q2", attachmentIds: [] },
        { idx: 2, content: "Q3", attachmentIds: [] },
      ],
      myTrackMessages: [
        { turnIdx: 0, status: "done", content: "A1" },
        { turnIdx: 1, status: "skipped", content: "" },
        { turnIdx: 2, status: "pending", content: "" },
      ],
      currentTurnIdx: 2,
    });
    const assistantContents = msgs.filter((m) => m.role === "assistant").map((m) => m.content);
    expect(assistantContents).toEqual(["A1"]);
  });
});
```

- [ ] **Step 2: Implement**

```ts
// lib/message-builder.ts
export type CoreMessage = { role: "system" | "user" | "assistant"; content: string };

export function buildMessages(input: {
  systemPrompt: string;
  turns: { idx: number; content: string; attachmentIds: string[] }[];
  myTrackMessages: { turnIdx: number; status: string; content: string }[];
  currentTurnIdx: number;
}): CoreMessage[] {
  const out: CoreMessage[] = [];
  if (input.systemPrompt && input.systemPrompt.trim()) {
    out.push({ role: "system", content: input.systemPrompt });
  }
  const responseByTurn = new Map(input.myTrackMessages.map((m) => [m.turnIdx, m]));
  const sortedTurns = [...input.turns].sort((a, b) => a.idx - b.idx);
  for (const turn of sortedTurns) {
    if (turn.idx > input.currentTurnIdx) break;
    out.push({ role: "user", content: turn.content });
    if (turn.idx < input.currentTurnIdx) {
      const resp = responseByTurn.get(turn.idx);
      if (resp && resp.status === "done") {
        out.push({ role: "assistant", content: resp.content });
      }
      // pending/skipped/error → omitted
    }
  }
  return out;
}
```

(Multimodal expansion to attachments comes in M5.)

- [ ] **Step 3: Verify**

```bash
pnpm test tests/unit/message-builder.test.ts
```

- [ ] **Step 4: Commit**

```bash
git add lib/message-builder.ts tests/unit/message-builder.test.ts
git commit -m "feat(messages): build per-track message arrays preserving shared context"
```

### Task 2.5: Conversation create + turn API + SSE chat stream

**Files:**
- Create: `app/api/conversations/route.ts`, `app/api/conversations/[id]/turn/route.ts`, `app/api/chat/[trackId]/stream/route.ts`
- Create: `lib/stream-protocol.ts`

- [ ] **Step 1: SSE encoder**

```ts
// lib/stream-protocol.ts
export type SseEvent =
  | { type: "delta"; text: string }
  | { type: "tool-call"; name: string; args: unknown }
  | { type: "tool-result"; name: string; result: unknown }
  | { type: "done"; promptTokens?: number; completionTokens?: number }
  | { type: "error"; message: string };

export function encode(ev: SseEvent): string {
  return `data: ${JSON.stringify(ev)}\n\n`;
}
```

- [ ] **Step 2: Conversation create route**

```ts
// app/api/conversations/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { readSessionCookie } from "@/lib/session-cookie";
import { getSessionUser } from "@/lib/auth";

const Body = z.object({
  systemPrompt: z.string().optional().default(""),
  tracks: z.array(z.object({
    providerId: z.string(),
    modelName: z.string(),
    apiKeyId: z.string(),
  })).min(1),
});

export async function POST(req: NextRequest) {
  const sid = await readSessionCookie();
  const user = sid ? await getSessionUser(sid) : null;
  if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });

  const conv = await db.conversation.create({
    data: {
      userId: user.id,
      systemPrompt: parsed.data.systemPrompt,
      tracks: {
        create: parsed.data.tracks.map((t, i) => ({
          providerId: t.providerId, modelName: t.modelName, apiKeyId: t.apiKeyId,
          colorHue: (i * 100) % 360, orderIdx: i,
        })),
      },
    },
    include: { tracks: true },
  });
  return NextResponse.json({ id: conv.id, tracks: conv.tracks.map((t) => ({ id: t.id, providerId: t.providerId, modelName: t.modelName, colorHue: t.colorHue, orderIdx: t.orderIdx })) });
}

export async function GET() {
  const sid = await readSessionCookie();
  const user = sid ? await getSessionUser(sid) : null;
  if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });
  const list = await db.conversation.findMany({
    where: { userId: user.id }, orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, updatedAt: true },
  });
  return NextResponse.json(list);
}
```

- [ ] **Step 3: Turn create route**

```ts
// app/api/conversations/[id]/turn/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { readSessionCookie } from "@/lib/session-cookie";
import { getSessionUser } from "@/lib/auth";

const Body = z.object({
  content: z.string().min(1),
  attachmentIds: z.array(z.string()).default([]),
  trackIds: z.array(z.string()).min(1),
});

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const sid = await readSessionCookie();
  const user = sid ? await getSessionUser(sid) : null;
  if (!user) return NextResponse.json({ error: "unauth" }, { status: 401 });

  const conv = await db.conversation.findUnique({ where: { id: params.id }, include: { turns: true, tracks: true } });
  if (!conv || conv.userId !== user.id) return NextResponse.json({ error: "not found" }, { status: 404 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });

  const idx = conv.turns.length;
  await db.$transaction(async (tx) => {
    await tx.conversationTurn.create({
      data: {
        conversationId: conv.id, idx,
        content: parsed.data.content, attachmentIds: JSON.stringify(parsed.data.attachmentIds),
      },
    });
    for (const trackId of parsed.data.trackIds) {
      await tx.trackMessage.create({ data: { trackId, turnIdx: idx, status: "pending" } });
    }
    await tx.conversation.update({ where: { id: conv.id }, data: { updatedAt: new Date() } });
  });

  return NextResponse.json({ turnIdx: idx });
}
```

- [ ] **Step 4: SSE stream route**

```ts
// app/api/chat/[trackId]/stream/route.ts
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { readSessionCookie } from "@/lib/session-cookie";
import { getSessionUser } from "@/lib/auth";
import { resolveModel } from "@/lib/providers";
import { decrypt } from "@/lib/crypto";
import { buildMessages } from "@/lib/message-builder";
import { encode } from "@/lib/stream-protocol";
import { streamText } from "ai";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { trackId: string } }) {
  const sid = await readSessionCookie();
  const user = sid ? await getSessionUser(sid) : null;
  if (!user) return new Response("unauth", { status: 401 });

  const turnIdx = Number(req.nextUrl.searchParams.get("turnIdx"));
  if (Number.isNaN(turnIdx)) return new Response("bad turnIdx", { status: 400 });

  const track = await db.conversationTrack.findUnique({
    where: { id: params.trackId },
    include: { conversation: { include: { turns: true } }, messages: true },
  });
  if (!track || track.conversation.userId !== user.id) return new Response("not found", { status: 404 });
  if (!track.apiKeyId) return new Response("api key missing", { status: 400 });
  const apiKey = await db.apiKey.findUnique({ where: { id: track.apiKeyId } });
  if (!apiKey) return new Response("api key not found", { status: 400 });

  const messages = buildMessages({
    systemPrompt: track.conversation.systemPrompt ?? "",
    turns: track.conversation.turns.map((t) => ({ idx: t.idx, content: t.content, attachmentIds: JSON.parse(t.attachmentIds) })),
    myTrackMessages: track.messages.map((m) => ({ turnIdx: m.turnIdx, status: m.status, content: m.content })),
    currentTurnIdx: turnIdx,
  });

  const model = resolveModel({ providerId: track.providerId, modelName: track.modelName, apiKey: { baseUrl: apiKey.baseUrl } }, decrypt(apiKey.encryptedKey));

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      const startedAt = new Date();
      let firstTokenAt: Date | null = null;
      let acc = "";
      try {
        await db.trackMessage.update({
          where: { trackId_turnIdx: { trackId: track.id, turnIdx } },
          data: { status: "streaming", startedAt },
        });
        const result = streamText({ model, messages });
        for await (const part of result.fullStream) {
          if (part.type === "text-delta") {
            if (!firstTokenAt) {
              firstTokenAt = new Date();
              await db.trackMessage.update({ where: { trackId_turnIdx: { trackId: track.id, turnIdx } }, data: { firstTokenAt } });
            }
            acc += part.textDelta;
            controller.enqueue(enc.encode(encode({ type: "delta", text: part.textDelta })));
          }
        }
        const usage = await result.usage;
        await db.trackMessage.update({
          where: { trackId_turnIdx: { trackId: track.id, turnIdx } },
          data: {
            status: "done", content: acc, finishedAt: new Date(),
            promptTokens: usage.promptTokens ?? null, completionTokens: usage.completionTokens ?? null,
          },
        });
        controller.enqueue(enc.encode(encode({ type: "done", promptTokens: usage.promptTokens, completionTokens: usage.completionTokens })));
      } catch (e) {
        const message = (e as Error).message;
        await db.trackMessage.update({
          where: { trackId_turnIdx: { trackId: track.id, turnIdx } },
          data: { status: "error", errorMessage: message, finishedAt: new Date() },
        });
        controller.enqueue(enc.encode(encode({ type: "error", message })));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
```

- [ ] **Step 5: Commit**

```bash
git add app/api/conversations app/api/chat lib/stream-protocol.ts
git commit -m "feat(chat): conversation create, turn submit, per-track SSE stream"
```

### Task 2.6: Minimal `/c/[id]` page that drives end-to-end loop

**Files:** Create `app/c/[conversationId]/page.tsx`, `components/conversation/MinimalChat.tsx`

- [ ] **Step 1: Page (server component) loads conversation**

```tsx
// app/c/[conversationId]/page.tsx
import { db } from "@/lib/db";
import { readSessionCookie } from "@/lib/session-cookie";
import { getSessionUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { MinimalChat } from "@/components/conversation/MinimalChat";

export default async function Page({ params }: { params: { conversationId: string } }) {
  const sid = await readSessionCookie();
  const user = sid ? await getSessionUser(sid) : null;
  if (!user) redirect("/login");
  const conv = await db.conversation.findUnique({
    where: { id: params.conversationId },
    include: { tracks: true, turns: { orderBy: { idx: "asc" } } },
  });
  if (!conv || conv.userId !== user.id) redirect("/");
  return <MinimalChat conv={JSON.parse(JSON.stringify(conv))} />;
}
```

- [ ] **Step 2: Client component**

```tsx
// components/conversation/MinimalChat.tsx
"use client";
import { useState } from "react";

export function MinimalChat({ conv }: { conv: any }) {
  const [turns, setTurns] = useState<any[]>(conv.turns ?? []);
  const [responses, setResponses] = useState<Record<string, Record<number, string>>>({});
  const [input, setInput] = useState("");

  async function send() {
    if (!input.trim()) return;
    const trackIds = conv.tracks.map((t: any) => t.id);
    const res = await fetch(`/api/conversations/${conv.id}/turn`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: input, attachmentIds: [], trackIds }),
    });
    const { turnIdx } = await res.json();
    const newTurn = { idx: turnIdx, content: input };
    setTurns((p) => [...p, newTurn]);
    setInput("");

    for (const t of conv.tracks) {
      const stream = await fetch(`/api/chat/${t.id}/stream?turnIdx=${turnIdx}`);
      const reader = stream.body!.getReader(); const dec = new TextDecoder();
      let buf = "";
      (async () => {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value);
          const lines = buf.split("\n\n"); buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const ev = JSON.parse(line.slice(6));
            if (ev.type === "delta") {
              setResponses((prev) => ({ ...prev, [t.id]: { ...(prev[t.id] ?? {}), [turnIdx]: (prev[t.id]?.[turnIdx] ?? "") + ev.text } }));
            }
          }
        }
      })();
    }
  }

  return (
    <main className="p-6 max-w-5xl mx-auto font-serif">
      <h1 className="text-xl mb-4 italic">{conv.title}</h1>
      {turns.map((t) => (
        <div key={t.idx} className="mb-6">
          <div className="bg-[#f9f5ec] border-l-4 border-black p-3 mb-3">{t.content}</div>
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${conv.tracks.length}, minmax(0,1fr))` }}>
            {conv.tracks.map((tr: any) => (
              <div key={tr.id} className="border bg-white p-3 text-sm">
                <div className="text-xs uppercase tracking-wider mb-2">{tr.providerId} / {tr.modelName}</div>
                <div className="whitespace-pre-wrap">{responses[tr.id]?.[t.idx] ?? "…"}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="flex gap-2 mt-6">
        <input value={input} onChange={(e) => setInput(e.target.value)} className="flex-1 border p-2" placeholder="问点什么…" />
        <button onClick={send} className="bg-black text-white px-4">发送</button>
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Bootstrap "/new" → create conv → redirect**

```tsx
// app/new/page.tsx
"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function NewPage() {
  const router = useRouter();
  const [keys, setKeys] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => { fetch("/api/keys").then((r) => r.json()).then(setKeys); }, []);

  async function start() {
    if (!selected) return;
    const k = keys.find((x) => x.id === selected);
    const tracks = [{ providerId: k.providerId, modelName: defaultModel(k.providerId), apiKeyId: k.id }];
    const r = await fetch("/api/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tracks }) });
    const { id } = await r.json();
    router.push(`/c/${id}`);
  }
  return (
    <main className="p-8 max-w-xl mx-auto font-serif">
      <h1 className="text-2xl mb-4">新会话</h1>
      <select className="border p-2 w-full mb-3" value={selected ?? ""} onChange={(e) => setSelected(e.target.value)}>
        <option value="">选一个 API key</option>
        {keys.map((k) => <option key={k.id} value={k.id}>{k.label} ({k.providerId})</option>)}
      </select>
      <button onClick={start} className="bg-black text-white px-4 py-2" disabled={!selected}>开始</button>
    </main>
  );
}

function defaultModel(providerId: string): string {
  switch (providerId) {
    case "openai": return "gpt-4o-mini";
    case "anthropic": return "claude-3-5-haiku-20241022";
    case "google": return "gemini-2.0-flash-exp";
    case "deepseek": return "deepseek-chat";
    default: return "";
  }
}
```

- [ ] **Step 4: Manual smoke test**

`pnpm dev`, login, save an OpenAI key in `/settings/keys`, go `/new`, pick the key, send "你好". Should see a streaming response.

- [ ] **Step 5: Commit**

```bash
git add app/c app/new components/conversation
git commit -m "feat(chat): minimal end-to-end single-model conversation page"
```

---

# Milestone 3: Multi-Model Compare (the core feature)

**Goal:** Multiple models concurrently — user picks N keys + models when starting, all stream in parallel, layout adapts dynamically. Stop / regenerate per-track. Conversation list in sidebar.

### Task 3.1: Model picker component

**Files:** Create `components/pickers/ModelPicker.tsx`, `components/pickers/ModelPickerItem.tsx`

- [ ] Render a multi-select dialog: list user's API keys grouped by provider; for each key, show models from catalog (or text input for `custom-*`); user picks combinations of `(apiKey, model)`. Returns array of `{ providerId, modelName, apiKeyId }`.
- [ ] Acceptance: visual snapshot in M11; functional test — picking 3 distinct (key, model) combos and pressing "确认" emits an array of 3.
- [ ] Commit: `feat(picker): multi-select model picker dialog`

### Task 3.2: Update `/new` to use multi-select picker

**Files:** Modify `app/new/page.tsx`

- [ ] Replace single-select with `<ModelPicker>`. POST to `/api/conversations` with all selected tracks.
- [ ] Commit: `feat(new): allow multi-model selection on conversation start`

### Task 3.3: Refactor `MinimalChat` into `<ConversationView>` with `<ModelGrid>`

**Files:** Create `components/conversation/ConversationView.tsx`, `components/conversation/ModelGrid.tsx`, `components/card/ModelCard.tsx`

- [ ] Split responsibilities — `ConversationView` orchestrates state and SSE, `ModelGrid` lays out cards by `layoutMode`, `ModelCard` renders one track's response with status, content area, footer (placeholder metadata), action buttons (stop/regen/copy/delete-stub).
- [ ] Commit: `refactor(conversation): split ConversationView, ModelGrid, ModelCard`

### Task 3.4: Stop / regenerate API + UI buttons

**Files:**
- Create: `app/api/chat/[trackId]/stop/route.ts`, `app/api/chat/[trackId]/regenerate/route.ts`
- Add: stop / regen handlers in `<ModelCard>`

- [ ] Stop: track an in-process `Map<string, AbortController>` keyed by `${trackId}:${turnIdx}`; `stop` calls `abort()`. SSE handler closes; status → "stopped"; content preserved.
- [ ] Regenerate: deletes the existing TrackMessage row (or resets to pending) and reopens an SSE stream for that `(trackId, turnIdx)`.
- [ ] Test (integration): mock provider that hangs, call stop, verify status="stopped" and content kept.
- [ ] Commit: `feat(chat): stop and regenerate per-track`

### Task 3.5: Layout switcher (columns / rows / tabs)

**Files:** Modify `components/conversation/ModelGrid.tsx`, `app/api/conversations/[id]/route.ts` (PATCH)

- [ ] `<ModelGrid>` receives `layoutMode` prop and renders Tailwind grid (`columns`), flex-col (`rows`), or single visible card with tab strip (`tabs`). PATCH `/api/conversations/[id]` to persist layout.
- [ ] Visual regression test added in M11.
- [ ] Commit: `feat(layout): three switchable model layouts persisted per-conversation`

### Task 3.6: Sidebar conversation list

**Files:** Create `components/shell/AppShell.tsx`, `components/shell/Sidebar.tsx`

- [ ] AppShell layout: 200px sidebar + main flex; sidebar shows recent conversations from `GET /api/conversations`, active item highlighted. Click navigates `/c/[id]`. "+ 新会话" button → `/new`.
- [ ] Wrap `app/layout.tsx` with `AppShell` for authenticated routes only (use a route group `(authed)`).
- [ ] Commit: `feat(shell): AppShell with conversation sidebar`

---

# Milestone 4: Multi-Turn Shared Context

**Goal:** A conversation supports multiple turns; each new turn is broadcast to all current tracks; each track's SSE uses its own message history. Title auto-generated after first response. Add/remove tracks (no backfill yet — that's M5).

### Task 4.1: Display all turns + their per-track responses

**Files:** Modify `components/conversation/ConversationView.tsx`

- [ ] Server fetches `conversation.turns` and `track.messages`. Render a `<TurnList>` component that produces (UserTurn + ModelGrid) for each turn idx, and one final ModelGrid for "in flight" current turn.
- [ ] `<ModelGrid>` per turn shows the right `TrackMessage.content` for each track from props (already loaded server-side).
- [ ] Commit: `feat(conversation): render all historical turns`

### Task 4.2: Composer at bottom, send appends new turn

**Files:** Create `components/composer/Composer.tsx`

- [ ] Composer at the bottom; on submit, call `/api/conversations/[id]/turn` with `trackIds = currentTracks.map(id)`, then open SSE per track, just like in the minimal version, but rendering into the new turn's slot.
- [ ] ⌘/Ctrl+Enter shortcut.
- [ ] Commit: `feat(composer): bottom composer for multi-turn input`

### Task 4.3: Add/remove tracks (without backfill)

**Files:**
- Create: `app/api/conversations/[id]/tracks/route.ts`, `app/api/conversations/[id]/tracks/[trackId]/route.ts`

- [ ] POST: append a track; existing turns get TrackMessage rows with status="skipped" (until M5 backfill).
- [ ] DELETE: remove track and its TrackMessages.
- [ ] UI: "+ 模型" pill in header opens ModelPicker; clicking ✕ on a card asks confirm + deletes.
- [ ] Test (integration): adding a track creates 'skipped' messages for prior turns.
- [ ] Commit: `feat(tracks): add and remove tracks mid-conversation (no backfill yet)`

### Task 4.4: Title auto-generation

**Files:** Modify `app/api/chat/[trackId]/stream/route.ts`

- [ ] **Cheap-model lookup logic (concrete):**

```ts
// lib/title-gen.ts — pseudocode
const CHEAP_MODELS = [
  { providerId: "deepseek", modelName: "deepseek-chat" },
  { providerId: "openai", modelName: "gpt-4o-mini" },
  { providerId: "anthropic", modelName: "claude-3-5-haiku-20241022" },
  { providerId: "google", modelName: "gemini-2.0-flash-exp" },
];
async function pickCheapModel(userId: string) {
  const keys = await db.apiKey.findMany({ where: { userId } });
  for (const cheap of CHEAP_MODELS) {
    const k = keys.find((x) => x.providerId === cheap.providerId);
    if (k) return { apiKey: k, modelName: cheap.modelName };
  }
  return null;
}
```

- [ ] After the first turn (`turnIdx === 0`) of any track finishes successfully and `Conversation.title === "新会话"`, call `pickCheapModel(userId)`; if found, use AI SDK `generateText` to produce ≤12-char title with prompt: `"用不超过 12 字给这段对话起个简短中文标题：\n\nUSER: {firstUserMessage}\n\nASSISTANT: {firstResponse}\n\n标题："`. Update `Conversation.title`. Fire-and-forget (don't block the SSE response).
- [ ] If no cheap model is available, fall back to first 12 chars of user's first message. (TODO v2: let user pick a default title-gen key.)
- [ ] Commit: `feat(title): auto-generate conversation title after first response`

---

# Milestone 5: History Backfill

**Goal:** When a track is added mid-conversation, replay all prior turns through it sequentially with live streaming feedback. Cost preview shown beforehand. Cancellable. Failures don't block other tracks.

### Task 5.1: Backfill streaming endpoint (TDD)

**Files:**
- Create: `app/api/conversations/[id]/tracks/[trackId]/backfill/route.ts`
- Create: `tests/integration/backfill.test.ts`

- [ ] **Step 1: Failing test (with mock provider)**

(See M12 Task 12.1 for the deterministic mock provider; if not yet built when M5 is implemented, write the test against a `vi.mock` of `streamText` returning sequential controllable streams.)

Test cases:
- 3 historical turns → 3 sequential calls → 3 `done` TrackMessages
- middle turn errors → first 1 done, that turn errored, last 1 skipped
- backfill receives `cancel` query param → marks remaining turns as skipped

- [ ] **Step 2: Implement endpoint**

Returns SSE; events: `{type:"backfill-progress",current,total}`, `{type:"backfill-turn-delta",turnIdx,text}`, `{type:"backfill-turn-done",turnIdx}`, `{type:"backfill-turn-error",turnIdx,message}`, `{type:"backfill-done"}`.

Inside, sequentially loop over historical turns; for each, build messages, call `streamText`, accumulate, write TrackMessage. If user calls DELETE on track, abort.

- [ ] **Step 3: Verify**
- [ ] **Step 4: Commit:** `feat(backfill): sequential streaming backfill endpoint`

### Task 5.2: Cost preview helper

**Files:** Create `lib/pricing.ts`, `tests/unit/pricing.test.ts`

- [ ] **TDD:** `estimateBackfillCost({ provider, model, turns, avgResponseTokens })` returns `{ in, out, total }` in dollars from catalog pricing.
- [ ] Commit: `feat(pricing): backfill cost estimator`

### Task 5.3: Add-model dialog with cost preview

**Files:** Modify `components/pickers/ModelPicker.tsx`

- [ ] When invoked from a conversation that has historical turns, before confirming show: "此操作将向 X 发送约 N 轮历史，预计消耗 ~$Y" (per selected model). On confirm: POST to `/api/conversations/[id]/tracks` then GET the backfill SSE stream.
- [ ] Commit: `feat(picker): show backfill cost preview when adding mid-conversation`

### Task 5.4: ModelCard backfill UI states

**Files:** Modify `components/card/ModelCard.tsx`

- [ ] Render "灰底 + 进度条占位" for any TrackMessage with status="pending" during backfill, fill in with streamed text as `backfill-turn-delta` arrives.
- [ ] Header pill in ConversationHeader: "📚 正在补播 GPT-4o · 3/5"; clicking opens cancel button → DELETE backfill (or just stop server-side controller).
- [ ] Commit: `feat(backfill): UI progress + cancel + per-card streaming fill`

### Task 5.5: "Skip rest" + retry-failed-turn

**Files:** Modify backfill route + ModelCard

- [ ] Cancel midway: remaining TrackMessages → status="skipped".
- [ ] Per-card "重试该轮" button on errored backfill messages.
- [ ] Commit: `feat(backfill): skip and retry controls`

---

# Milestone 6: Multimodal Upload

**Goal:** Users can attach images and PDFs to a turn; vision-capable models receive them as structured content; non-vision providers fall back to extracted text (PDFs) or get UI-blocked (images).

### Task 6.0: Add `UploadedFile` model

**Files:** Modify `prisma/schema.prisma`

- [ ] **Step 1: Append model**

```prisma
model UploadedFile {
  id        String   @id @default(cuid())
  userId    String
  filename  String
  mimeType  String
  sizeBytes Int
  path      String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@index([userId])
}
```

Add to `User`: `uploadedFiles UploadedFile[]`

- [ ] **Step 2: Migrate**

```bash
pnpm prisma:migrate -- --name uploaded_files
```

- [ ] **Step 3: Commit**

```bash
git add prisma/
git commit -m "feat(db): add UploadedFile model"
```

### Task 6.1: Upload endpoint + storage

**Files:**
- Create: `app/api/upload/route.ts`, `tests/integration/upload.test.ts`

- [ ] Multipart POST; validate mime (`image/png`, `image/jpeg`, `image/webp`, `application/pdf`); enforce 10MB; write to `data/uploads/{userId}/{cuid}.{ext}`; insert UploadedFile row.
- [ ] Test (integration): bad mime rejected, oversized rejected, valid file persists with correct row.
- [ ] Commit: `feat(upload): multipart endpoint + storage`

### Task 6.2: Composer attachment UI

**Files:** Create `components/composer/AttachmentChips.tsx`, `components/composer/FileUploadButton.tsx`

- [ ] Composer accepts paste/drag/click upload; chips show filename + remove button. Submission sends `attachmentIds` to turn endpoint.
- [ ] Commit: `feat(composer): file attachment chips`

### Task 6.3: Extend message-builder for multimodal (TDD)

**Files:** Modify `lib/message-builder.ts`, `tests/unit/message-builder.test.ts`

- [ ] **Failing test:** When a turn has `attachmentIds: ["a"]` and provider supports vision, the user message becomes a content array `[{type:"text",text}, {type:"image",image:<bytes>}]`. When provider doesn't support vision, image attachments are dropped + a flag is returned for UI to surface; PDFs always get text-extracted.
- [ ] Implement: take `attachments: UploadedFile[]` and `capabilities` flag; produce AI SDK-shaped content blocks. PDFs unsupported by provider → use `pdf-parse` server-side → text appended to user message.
- [ ] Commit: `feat(messages): multimodal content blocks per provider capability`

### Task 6.4: Wire attachment loading into stream route

**Files:** Modify `app/api/chat/[trackId]/stream/route.ts`

- [ ] For each turn in messages: if it has attachments, fetch `UploadedFile` rows, read bytes, pass to message-builder along with the model's `vision` capability from catalog (or `track.apiKey.capabilities` for custom).
- [ ] Commit: `feat(chat): pipe attachments into per-track streams`

### Task 6.5: ModelPicker grays out incompatible models when attachments present

**Files:** Modify `components/pickers/ModelPicker.tsx`

- [ ] If composer has any image attachment, models with `vision: false` are visually disabled with "不支持图片" tooltip in the picker.
- [ ] Commit: `feat(picker): disable non-vision models when image attached`

---

# Milestone 7: Rich Markdown + KaTeX + shiki

**Goal:** Streaming-friendly Markdown rendering with math formulas (`$inline$`, `$$block$$`) and code highlighting; copy buttons for code blocks and entire response.

### Task 7.1: MarkdownRenderer component

**Files:** Create `components/markdown/MarkdownRenderer.tsx`, `components/markdown/CodeBlock.tsx`

- [ ] Use `react-markdown` + `remark-math` + `rehype-katex` (CSS imported in `app/layout.tsx` from `katex/dist/katex.min.css`); replace `code` block renderer with `<CodeBlock>` that uses `shiki` (via `bundledLanguages`/`bundledThemes` for client-side, theme="github-light" + "github-dark" with media query swap).
- [ ] **Streaming-safe:** the Markdown is re-rendered on every delta; ensure shiki highlighter is memoized to avoid CPU thrash.
- [ ] Tests (unit, jsdom): renders `# Hello` as `<h1>`, renders `$x^2$` with `.katex` class, renders fenced ts code block with `<pre>`+highlighted spans.
- [ ] Commit: `feat(markdown): Markdown + KaTeX + shiki renderer`

### Task 7.2: Replace plain text in ModelCard with MarkdownRenderer

**Files:** Modify `components/card/ModelCard.tsx`

- [ ] Use `<MarkdownRenderer source={message.content} />`.
- [ ] Commit: `feat(card): render responses as Markdown with math + code highlighting`

### Task 7.3: Copy buttons

**Files:** Modify `components/markdown/CodeBlock.tsx`, `components/card/CardActions.tsx`

- [ ] Per code-block: floating copy button (top-right, appears on hover); writes to clipboard, shows ✓ for 1.5s.
- [ ] Per card: "复制全部" action — copies the raw Markdown source.
- [ ] Commit: `feat(card): copy code block and copy entire response`

---

# Milestone 8: Web Search Tool

**Goal:** Conversation-level "联网" toggle; when on, all tracks get a `webSearch` tool that calls Tavily; tool calls and results stream as SSE events, rendered as a yellow strip in the card.

### Task 8.1: Tavily-backed webSearch tool (TDD)

**Files:** Create `lib/tools/web-search.ts`, `tests/unit/web-search.test.ts`

- [ ] **TDD:** Use `msw` to mock `https://api.tavily.com/search`; verify the tool sends correct body, returns markdown-ified results, and bubbles error string when status≠200 or quota exhausted.
- [ ] Read `TAVILY_API_KEY` env, with admin-set DB override (Setting model — add in next task or trivially get from env for now).
- [ ] Commit: `feat(search): Tavily-backed webSearch tool`

### Task 8.2: Conversation-level toggle + wire into stream route

**Files:** Modify `app/api/conversations/[id]/route.ts`, `app/api/chat/[trackId]/stream/route.ts`

- [ ] PATCH route updates `enableWebSearch`. Stream route conditionally passes `tools: { webSearch }` and `maxSteps: 5` to `streamText` when enabled.
- [ ] Stream `tool-call` and `tool-result` events through SSE.
- [ ] Commit: `feat(search): plumb webSearch tool through streaming`

### Task 8.3: ToolCallStrip component

**Files:** Create `components/card/ToolCallStrip.tsx`, modify `ModelCard`

- [ ] Yellow strip "🔍 正在搜索：<query>"; once result arrives, collapses to "🔍 已搜索：<query>" (clickable to expand and see top results).
- [ ] Commit: `feat(card): tool call progress strip`

---

# Milestone 9: Logo System & Endpoint Override

**Goal:** Built-in vendor logos display on cards/picker; users can upload custom logos for their keys; built-in endpoints can be overridden per-key with a "restore default" button.

### Task 9.1: Bundle built-in logo SVGs

**Files:** Create `public/logos/{providerId}.svg` for openai/anthropic/google/deepseek/minimax/moonshot/zhipu

- [ ] Source single-color SVG marks (under fair brand display); place in `public/logos/`. Add a 1-line attribution in `docs/credits.md`.
- [ ] Commit: `chore(assets): bundle built-in vendor logos`

### Task 9.2: ModelLogo component with fallback

**Files:** Create `components/card/ModelLogo.tsx`, `lib/logos.ts`, `tests/unit/logos.test.ts`

- [ ] `<ModelLogo apiKey | providerId />` resolves: `apiKey.logoPath` > catalog `logoPath` > generated fallback (first letter on hashed-color block).
- [ ] Commit: `feat(logos): ModelLogo with cascading fallback`

### Task 9.3: Logo upload endpoint

**Files:** Create `app/api/keys/[id]/logo/route.ts`

- [ ] POST multipart, validate (PNG/SVG/JPG, ≤256KB), resize to 64×64 (use `sharp`), save to `data/logos/{userId}/{apiKeyId}.{ext}`, update `ApiKey.logoPath`.
- [ ] Commit: `feat(logos): custom logo upload`

### Task 9.4: KeyForm with endpoint override + alternative endpoints + restore default

**Files:** Modify `app/settings/keys/page.tsx`

- [ ] Replace minimal form with one that:
  - shows catalog default URL as placeholder (when baseUrl is empty)
  - shows quick-pick buttons from `alternativeEndpoints` (if catalog has any)
  - shows "↻ 恢复默认" button — sets `baseUrl` to null (and on save, normalizes value === default to null)
  - shows current logo + "更换 logo" button
- [ ] Commit: `feat(keys): full key form with endpoint override and logo upload`

### Task 9.5: Capability flags on custom-* keys

**Files:** Modify form + `lib/providers.ts` resolution chain

- [ ] When `providerId === "custom"`: present checkboxes for vision/tools/streaming; persist as JSON in `capabilities`. Use this in message-builder + ModelPicker for custom endpoints.
- [ ] Commit: `feat(custom): capability flags for custom OpenAI-compatible endpoints`

### Task 9.6: Auto-fetch model list for custom endpoints

**Files:** Create `app/api/keys/[id]/list-models/route.ts`

- [ ] After creating a custom endpoint, server-side issues `GET {baseUrl}/models` with the user's key; on success, returns model list (cache to localStorage for picker). On 4xx/404, return empty + UI shows manual input field for model name.
- [ ] Commit: `feat(custom): auto-fetch model list when supported`

---

# Milestone 10: Editorial Visual Polish

**Goal:** Take the functional UI from M0–M9 and apply the full Editorial / 杂志风 visual system. Define design tokens; rebuild components against them; ship light + dark themes; match the mockup that the user approved.

### Task 10.1: Design tokens

**Files:** Create `styles/theme.css`, modify `styles/globals.css`, `tailwind.config.ts`

- [ ] Define CSS custom properties for both `:root` (light) and `[data-theme="dark"]` (dark): `--color-surface`, `--color-paper`, `--color-text`, `--color-accent-red`, `--color-accent-green`, etc., per the spec §7. Map to Tailwind theme via `colors: { surface: 'var(--color-surface)', ... }`.
- [ ] Type scale (Inter, Georgia, JetBrains Mono) and load via `next/font`.
- [ ] Commit: `feat(theme): editorial design tokens with light + dark`

### Task 10.2: Theme switcher component

**Files:** Create `components/shell/ThemeSwitcher.tsx`

- [ ] Three-state toggle: system / light / dark; persists to localStorage; sets `data-theme` attribute on `<html>`.
- [ ] Commit: `feat(theme): theme switcher with system follow`

### Task 10.3: Restyle AppShell + Sidebar

- [ ] Apply tokens; sidebar in paper-cream surface; selected item black background; serif italic logo top-left.
- [ ] Commit: `style(shell): apply editorial tokens`

### Task 10.4: Restyle Composer + Header pills

- [ ] Pills (联网 / SystemPrompt / Layout / + 模型) styled per spec; black-pill primary "发送".
- [ ] Commit: `style(composer): editorial pill styles`

### Task 10.5: Restyle ModelCard

- [ ] Top 3px color band per `colorHue`; left-aligned `01 / GPT-4o` label with logo; metadata footer (⏱ ↑ ↓ $); pulse indicator + blinking caret while streaming; user turn shown with thick black left border quote style.
- [ ] Commit: `style(card): editorial ModelCard with status animations`

### Task 10.6: Restyle MarkdownRenderer + KaTeX color tuning

- [ ] Pick KaTeX colors that match Editorial palette in light + dark; body uses Georgia for prose, JetBrains Mono for code (shiki theme = github-light → custom palette mapping).
- [ ] Commit: `style(markdown): editorial typography for prose, code, math`

### Task 10.7: Visual regression baselines

**Files:** Modify `tests/e2e/`

- [ ] Add Playwright visual snapshots for: login page, empty conversation, 2-model compare with mock streaming midway, 3-model compare with one in tool-call state, settings/keys page. Three breakpoints × two themes.
- [ ] Commit: `test(visual): editorial visual regression baselines`

---

# Milestone 11: Admin & Deployment

**Goal:** First-run flow, invitations, Tavily key admin UI, Dockerfile + compose, backup script. End state: a fresh server can `docker compose up`, follow first-run flow, and be reachable behind Caddy.

### Task 11.1: Settings model for admin-managed keys

**Files:** Modify `prisma/schema.prisma` (add Setting), migrate

- [ ] `Setting { key String @id, value String }`. Used for `tavily_api_key` (admin override of env), maybe `feature_flags`.
- [ ] Commit: `feat(db): Setting key/value table`

### Task 11.2: Admin page

**Files:** Create `app/admin/page.tsx`, `app/api/admin/invitations/route.ts`, `app/api/admin/users/route.ts`, `app/api/admin/settings/route.ts`

- [ ] Guarded by `isAdmin` check. Sections:
  - Invitations: list / generate / revoke (set expiresAt to past)
  - Users: list (display name, last seen, count of conversations)
  - Settings: Tavily key (mask after save), Tavily monthly count + reset
- [ ] Commit: `feat(admin): invitations, users, settings page`

### Task 11.3: Dockerfile + standalone build

**Files:** Create `Dockerfile`, modify `next.config.mjs` to enable standalone output

```js
// next.config.mjs
export default { output: "standalone" };
```

- [ ] Multi-stage build per spec. Build locally:

```bash
docker build -t compare:dev .
```

- [ ] Commit: `chore(deploy): production Dockerfile`

### Task 11.4: docker-compose + .env.example finalize

**Files:** Create `docker-compose.yml`, `.env.example` (already exists, fill in)

- [ ] **Step 1: Write docker-compose.yml**

```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file: .env
    volumes:
      - ./data:/app/data
    restart: unless-stopped
```

- [ ] **Step 2: Run end-to-end**

```bash
docker compose up -d --build
docker compose exec app pnpm prisma migrate deploy
docker compose exec app pnpm tsx scripts/create-admin.ts
```

Visit `http://localhost:3000/login` — verify works.

- [ ] **Step 3: Commit:** `chore(deploy): docker-compose + env example`

### Task 11.5: Backup script

**Files:** Create `scripts/backup.sh`

```bash
#!/usr/bin/env bash
set -euo pipefail
TS=$(date +%Y%m%d_%H%M%S)
mkdir -p data/backups
cp data/data.db "data/backups/data_${TS}.db"
find data/backups -name "data_*.db" -mtime +30 -delete
```

- [ ] Manual test; commit: `chore(backup): daily SQLite backup script`

### Task 11.6: Rate limiter

**Files:** Create `lib/rate-limit.ts`, plug into `/api/conversations/[id]/turn`

- [ ] In-memory token bucket per userId, 30 turns/minute. 429 response with `Retry-After`.
- [ ] Test (unit): bucket math.
- [ ] Commit: `feat(security): per-user rate limit on turn submission`

### Task 11.7: pino logger

**Files:** Create `lib/logger.ts`, replace ad-hoc `console` calls

- [ ] Pino in JSON mode → stdout. Log: login, key ops, provider error, tool call.
- [ ] Commit: `chore(logging): structured logs via pino`

---

# Milestone 12: Mock Provider, E2E, and Final QA

**Goal:** Lock in 80%+ coverage, deterministic E2E, ship-readiness checklist.

### Task 12.1: Mock provider for tests

**Files:** Create `lib/providers/mock-provider.ts`, modify `lib/providers.ts`

- [ ] Register a `mock` provider only when `NODE_ENV === "test"`. Implements AI SDK `LanguageModelV1` interface: streams a configurable script (`["Hello", " ", "world"]`), supports tool calls, can throw a configured error after N tokens.
- [ ] Re-run all integration tests using mock instead of real APIs.
- [ ] Commit: `test: deterministic mock LLM provider`

### Task 12.2: Full E2E happy path

**Files:** `tests/e2e/full-flow.spec.ts`

- [ ] Seed admin + invitation + register friend; friend logs in; saves a `mock` provider key; creates conversation with 2 mock models; sends "What is 2+2?"; asserts streaming text appears in both cards; adds a 3rd track; asserts backfill progress strip and 3rd card receiving content; switches layout columns→rows; refresh page, asserts state persists.
- [ ] Commit: `test(e2e): full multi-model conversation happy path`

### Task 12.3: Accessibility scan

**Files:** Modify E2E spec

- [ ] Inject `@axe-core/playwright` on login, /settings/keys, /c/[id]; fail on serious violations.
- [ ] Commit: `test(a11y): axe scan critical pages`

### Task 12.4: Coverage gate

```bash
pnpm test:cov
```

- [ ] Verify ≥80% lines/functions/statements; fix gaps with targeted unit tests in any module below threshold.
- [ ] Commit: `test: bring coverage to 80%+`

### Task 12.5: Final docs + README

**Files:** Create `README.md`

- [ ] Include: short pitch, screenshots (from visual regression), `.env` setup, `docker compose up`, first-run admin / invite, key entry tutorial, screenshots from a 3-model compare, links to spec and plan.
- [ ] Commit: `docs(readme): user-facing setup guide`

---

# Final Acceptance Checklist

Before declaring v1 done:

- [ ] `docker compose up -d` from a clean clone works end-to-end
- [ ] First-run admin bootstrap produces credentials
- [ ] Admin generates invite → friend registers → adds OpenAI key → starts 3-model conversation → sees streaming → adds 4th model mid-conversation → sees backfill streaming → uploads photo → asks math question → KaTeX renders → asks coding question → shiki highlights → enables 联网 → model performs search and cites results → switches dark mode → all cards remain legible
- [ ] All tests green (`pnpm test`, `pnpm test:e2e`)
- [ ] Coverage ≥ 80%
- [ ] No console errors in DevTools during the full flow
- [ ] `pnpm build` succeeds; standalone container starts
- [ ] `data/data.db` and `data/uploads/` survive container restart
- [ ] Backup script produces a valid SQLite copy
