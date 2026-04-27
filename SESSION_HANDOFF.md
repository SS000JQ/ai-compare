# 会话交接文档 — Multi-Model AI Compare App
> 生成时间：2026-04-27
> 项目路径：D:/idea-create/AI

---

## 1. 项目背景

自托管多模型 AI 对比 Web 应用。供自己和几个朋友使用（BYO API Key 模式）。
核心功能：
- 每个用户自带自己的 API Key，加密保存（AES-256-GCM）
- 支持 OpenAI / Anthropic / Google Gemini / DeepSeek / Moonshot-Kimi / MiniMax / 智谱GLM / 阿里通义 / 自定义 OpenAI-compatible endpoint
- 单模型 SSE 流式聊天
- 多模型并发对比（每个模型一张卡片，独立 SSE 流）
- 共享上下文多轮对话
- 中途添加模型 + 历史回放（backfill）
- 图片/PDF 上传
- Markdown / KaTeX / GFM / Shiki 代码高亮渲染
- Tavily Web Search 工具
- Docker 单容器部署 + SQLite

---

## 2. 技术栈（约束，不可随意升级）

| 项目 | 版本 | 说明 |
|---|---|---|
| Next.js | 14.2.35 | App Router，不要升 15 |
| Prisma | ^6.19.3 | |
| @prisma/client | ^6.19.3 | |
| ai | **^4.3.19** | **必须保持 v4，不能升 v5** |
| @ai-sdk/openai | ^1.3.24 | |
| @ai-sdk/anthropic | ^1.2.12 | |
| @ai-sdk/google | ^1.2.22 | |
| @ai-sdk/deepseek | ^0.2.16 | |
| zod | **^3.25.76** | 不能升到 v4 |
| bcryptjs | ^3.0.3 | |
| react-markdown | ^10.1.0 | |
| rehype-sanitize | ^6.0.0 | |
| rehype-katex | ^7.0.1 | |
| remark-gfm | ^4.0.1 | |
| remark-math | ^6.0.0 | |
| SQLite | via Prisma | 数据库位于 data/data.db |

### AI SDK v4 流式 API（必须严格遵守）

```ts
// 正确：v4 写法
if (part.type === "text-delta") {
  content += part.textDelta;
}

// 错误：v5 写法，不能出现
if (part.type === "text") {
  content += part.text;
}
```

---

## 3. 当前 Git 状态

```
branch: master
最新 commit: 014fdaf feat: add self-hosted multi-model compare app
工作区：干净（只有 CODEx_HANDOFF.md 和 SESSION_HANDOFF.md 未跟踪）
```

### Commit 涵盖的文件（77 个文件，4594 行）

```
app/api/admin/invitations/route.ts
app/api/auth/login/route.ts
app/api/auth/logout/route.ts
app/api/auth/register-with-invite/route.ts
app/api/chat/compare/route.ts
app/api/chat/single/route.ts
app/api/conversations/[id]/route.ts
app/api/conversations/[id]/tracks/route.ts
app/api/conversations/route.ts
app/api/files/route.ts
app/api/keys/[id]/route.ts
app/api/keys/route.ts
app/api/providers/route.ts
app/chat/page.tsx
app/chat/single-chat-client.tsx
app/compare/compare-client.tsx
app/compare/page.tsx
app/globals.css
app/login/login-form.tsx
app/login/page.tsx
app/page.tsx
app/register/page.tsx
app/settings/page.tsx
components/compare/SseClient.ts
components/markdown/MarkdownRenderer.tsx
lib/api-response.ts
lib/auth.ts
lib/chat/conversations.ts
lib/chat/message-builder.ts
lib/chat/stream-track.ts
lib/crypto.ts
lib/db.ts
lib/files.ts
lib/keys.ts
lib/providers/catalog.ts
lib/providers/mock-provider.ts
lib/providers/resolve.ts
lib/session-cookie.ts
lib/sse/format.ts
lib/sse/parse.ts
lib/tools/tavily.ts
middleware.ts
next.config.mjs
prisma/migrations/20260427074158_app_core/migration.sql
prisma/schema.prisma
scripts/create-admin.ts
scripts/run-next.mjs
tests/e2e/auth-pages.spec.ts
tests/e2e/sanity.spec.ts
tests/integration/auth.test.ts
tests/integration/conversations.test.ts
tests/integration/keys.test.ts
tests/integration/message-builder.test.ts
tests/integration/routes.test.ts
tests/unit/api-response.test.ts
tests/unit/base-url.test.ts
tests/unit/crypto.test.ts
tests/unit/files.test.ts
tests/unit/markdown-renderer.test.tsx
tests/unit/mock-provider.test.ts
tests/unit/provider-catalog.test.ts
tests/unit/resolve-model.test.ts
tests/unit/session-cookie.test.ts
tests/unit/sse-parse.test.ts
tests/unit/stream-track.test.ts
tests/unit/tavily.test.ts
```

---

## 4. 已验证通过的项目

### npm run test
```
Test Files  18 passed (18)
Tests       51 passed (51)
Duration    5.29s
```

### Coverage（npm run test:cov）
```
statements  90.18%  ✅（阈值 80%）
branches    75.59%  ✅（阈值 75%）
functions   90.56%  ✅（阈值 80%）
lines       93.60%  ✅（阈值 80%）
```

### E2E（npm run test:e2e -- --project=chromium-desktop）
```
4 tests passed
```

---

## 5. 当前已知问题（需要新会话修复）

### 5.1 【重要】npm run build 失败

```
Error: Cannot find module '.../next/dist/compiled/jest-worker/processChild.js'
```

**根本原因：**
项目同时存在 `pnpm-lock.yaml` 和 npm 管理方式冲突。
pnpm 安装的 Next.js 包目录内容损坏（`dist/compiled/` 目录为空）。

**症状：**
`npm install` 直接失败：
```
npm error Cannot read properties of null (reading 'name')
```
或：
```
npm error Cannot read properties of null (reading 'matches')
```

**根本解决方向：**
方案 A（推荐）：安装 pnpm 后用 pnpm 重装：
```bash
npm install -g pnpm
pnpm install
npm run build
```

方案 B：完全清除后用 npm 重装：
```bash
Remove-Item -Recurse -Force node_modules
Remove-Item pnpm-lock.yaml
npm install --legacy-peer-deps
npm run build
```

### 5.2 Node.js 版本过高（v25.8.1）

Next.js 14 官方支持 Node.js <= 20。
Node 25 可能引入额外兼容问题。
建议切换到 Node 20 LTS：
```bash
nvm use 20
# 或者直接安装 Node 20 LTS
```

---

## 6. 代码质量审查结论（已读取关键文件）

### 6.1 ✅ AI SDK v4 正确使用

`lib/chat/stream-track.ts` 里正确使用了 v4：
```ts
for await (const part of result.fullStream) {
  if (part.type === "text-delta") {
    content += part.textDelta;
    await input.onDelta(part.textDelta);
  }
}
```
**没有 v5 的 `text` / `part.text` 写法。**

### 6.2 ✅ API Key 不泄露

`lib/keys.ts` 中：
- `toPublicApiKey()` 函数明确只返回安全字段，**不含 `encryptedKey`**
- `listApiKeys` / `createApiKey` / `updateApiKey` / `deleteApiKey` 全部返回 `ApiKeyPublic`
- 只有 `getDecryptedApiKey()` 解密，且要求 `userId` 匹配：
  ```ts
  const key = await db.apiKey.findFirst({ where: { id, userId } });
  ```

### 6.3 ✅ userId 隔离完整

已验证关键查询：
- `listApiKeys(userId)` → `where: { userId }`
- `createApiKey(userId, ...)` → `data: { userId, ... }`
- `updateApiKey(userId, id, ...)` → 先 `findFirst({ where: { id, userId } })`
- `deleteApiKey(userId, id)` → `deleteMany({ where: { id, userId } })`
- `getDecryptedApiKey(userId, id)` → `findFirst({ where: { id, userId } })`
- Conversation → `where: { id, userId }`
- UploadedFile → `where: { userId: user.id }`
- Track → `where: { id: trackId, conversation: { userId } }`

### 6.4 ✅ 多模型 SSE 架构正确

`app/api/chat/compare/route.ts`：
```ts
const jobs = created.tracks.map(async (track) => {
  enqueue("track-start", { trackId: track.id, ... });
  try {
    const content = await streamTrackToCallbacks({ ... });
    enqueue("track-done", { trackId: track.id, content });
  } catch (error) {
    await markTrackFailed({ ... });
    enqueue("track-error", { trackId: track.id, error: ... });
  }
});

await Promise.allSettled(jobs);  // ✅ 一个失败不影响其他
enqueue("all-done", { ... });
```

关键确认：
- ✅ 使用 `Promise.allSettled`，不是 `Promise.all`
- ✅ 每个 delta 都带 `trackId`
- ✅ 单个模型失败发 `track-error` 而不是 crash 整个 stream
- ✅ 有 `closed` flag 防止 controller 关闭后 enqueue

### 6.5 ✅ 前端 SSE parser 处理 chunk 边界

`lib/sse/parse.ts` 使用了 buffer 模式：
```ts
export class SseParser {
  private buffer = "";

  push(chunk: string): ParsedSseEvent[] {
    this.buffer += chunk;
    const parts = this.buffer.split("\n\n");
    this.buffer = parts.pop() ?? "";  // ✅ 保留半包
    return parts.map(parsePart).filter(...);
  }

  flush(): ParsedSseEvent[] { ... }  // ✅ 流结束后处理剩余
}
```

`components/compare/SseClient.ts` 正确使用：
```ts
const parser = new SseParser();
while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  const chunk = decoder.decode(value, { stream: true });
  for (const event of parser.push(chunk)) onEvent(event);
}
for (const event of parser.flush()) onEvent(event);
```

### 6.6 ✅ 多轮上下文不混入其他模型

`lib/chat/message-builder.ts`：
- `buildTrackMessages(trackId)` 按 `trackId` 查询该 track 的 `messages`
- 系统 prompt 来自 `conversation.systemPrompt`
- `conversation.turns` 是所有模型共享的 user turns
- 每个 track 只使用自己的 `track.messages` 作为 assistant history
- 状态过滤：只取 `status === "done"` 的 assistant message

### 6.7 ✅ Backfill（中途添加模型）正确实现

`lib/chat/conversations.ts` → `addTrackToConversation()`：
1. 查找 conversation（带 userId 隔离）
2. 如果 track 已存在，返回 `created: false`，不重复创建
3. 创建新 track
4. 为每个历史 turn 调用 `upsertTurnMessages()`，预建 user + pending assistant message

`app/api/conversations/[id]/tracks/route.ts`：
1. 发送 `track-created` 事件
2. 按 `turns` 顺序逐个调用 `streamTrackToCallbacks()`
3. 每轮发 `backfill-turn-start` / `backfill-delta` / `backfill-turn-done`
4. 单轮失败发 `backfill-error`，继续下一轮
5. 最后发 `backfill-done`

### 6.8 ✅ Markdown 渲染安全

`components/markdown/MarkdownRenderer.tsx`：
```ts
rehypePlugins: [rehypeSanitize, rehypeKatex]
```
- ✅ 使用 `rehypeSanitize` 防 XSS
- ✅ **没有** `dangerouslySetInnerHTML`
- ✅ 链接加了 `rel="noreferrer noopener"`

### 6.9 ✅ 文件上传安全

`lib/files.ts`：
- MIME 白名单：`image/png / image/jpeg / image/webp / application/pdf`
- 大小限制：图片 10MB，PDF 25MB
- 文件名随机：`${randomBytes(16).toString("hex")}${extension}`
- 路径：`data/uploads/{userId}/{randomName}`（使用 userId 作为子目录）
- 不暴露绝对路径，storagePath 存相对路径

### 6.10 ✅ Crypto 模块正确

`lib/crypto.ts`：
- AES-256-GCM
- 随机 IV（12 bytes）
- auth tag（16 bytes）
- 格式：`v1:{iv}:{authTag}:{ciphertext}`（base64url）
- scrypt 派生 key，使用固定 salt
- APP_SECRET 长度不足 32 位时 fail fast
- `timingSafeEqual` 防时序攻击

### 6.11 ✅ Base URL 安全

`lib/providers/resolve.ts` → `validateBaseUrl()`：
```ts
const DANGEROUS_PROTOCOLS = new Set(["file:", "ftp:", "gopher:", "javascript:"]);
if (DANGEROUS_PROTOCOLS.has(url.protocol) || !["http:", "https:"].includes(url.protocol)) {
  throw new Error("Base URL must use http or https");
}
```

### 6.12 ✅ Session Cookie 安全

`lib/session-cookie.ts`：
```ts
httpOnly: true
sameSite: "lax"
secure: process.env.NODE_ENV === "production"
```

### 6.13 ✅ Tavily 无 Key 时不崩

```ts
const apiKey = process.env.TAVILY_API_KEY;
if (!apiKey) {
  return { enabled: false, results: [] };
}
```

---

## 7. Prisma Schema 摘要

模型列表（全部已 migrate）：
- `User`：id / username / passwordHash / displayName / isAdmin
- `Invitation`：code / createdBy / usedBy / expiresAt / usedAt
- `Session`：tokenHash(unique) / userId / expiresAt
- `ApiKey`：userId / providerId / label / encryptedKey / baseUrlOverride / capabilities / logoPath
- `Conversation`：userId / title / systemPrompt / enableWebSearch / layoutMode
- `ConversationTurn`：conversationId / idx / content / attachmentIds
- `ConversationTrack`：conversationId / providerId / modelId / apiKeyId / colorHue / orderIdx / active
- `TrackMessage`：trackId / turnIdx / role / status / content / errorMessage / toolCalls / tokens / timing
- `UploadedFile`：userId / filename / mimeType / sizeBytes / storagePath
- `Setting`：key / value

---

## 8. 你的任务

### 首要任务：修复 build

```bash
# 方案 A（推荐，如果系统有 pnpm）
npm install -g pnpm
pnpm install
npm run build

# 方案 B（完全用 npm 重装）
Remove-Item -Recurse -Force node_modules  # PowerShell
Remove-Item pnpm-lock.yaml
npm install --legacy-peer-deps
npm run build

# 如果 Node 版本是 v25，建议先切到 v20
nvm use 20
```

### 修复完成后验证

```bash
npm run test         # 必须 18 files / 51 tests passed
npm run test:cov     # branches >= 75%，其余 >= 80%
npm run build        # 必须通过
docker compose build # 必须通过
```

### 其次：补充功能缺口

以下功能可能只有后端实现，前端 UI 尚不完整，需要检查并补齐：

1. **比较页面 UI**（`app/compare/compare-client.tsx`）
   - 多模型选择器
   - 卡片动态布局
   - 流式状态显示（pending / streaming / done / failed）
   - 中途添加模型按钮
   - backfill 进度显示

2. **对话历史页面**
   - 历史对话列表
   - 对话详情（多 track 历史）
   - 继续对话入口

3. **设置页面**（`app/settings/page.tsx`）
   - API Key 列表显示
   - 添加/编辑/删除 API Key
   - Base URL override 输入 + 恢复默认按钮

4. **文件上传 UI**
   - 在聊天/对比页面的文件上传入口
   - 文件预览
   - 关联文件到消息

### 最后：提交并报告

```bash
git add -A
git commit -m "fix: resolve build dependency and complete UI gaps"
```

报告格式：
```
## 完成情况
- build: pass/fail
- test: pass/fail（X files / Y tests）
- docker: pass/fail
- 补充的功能：...
- 修复的问题：...
- 剩余限制：...
```

---

## 9. 重要约束提醒

1. **不要升级 AI SDK 到 v5**（breaking change：part shape 变了）
2. **不要升级 Prisma 到 v7**（generator 路径变了）
3. **不要升级 zod 到 v4**（AI SDK v4 peer dep 是 zod v3）
4. **不要删除测试来让 CI 通过**
5. **不要降低 coverage 阈值**
6. **所有数据库查询必须带 userId 隔离**
7. **API Key 永远不能在 API response 里以明文或密文返回**
8. **SSE event 每个 delta 必须带 trackId**
9. **多模型 stream 必须用 Promise.allSettled，不能用 Promise.all**
10. **Markdown 渲染必须经过 rehype-sanitize**

---

## 10. 本地启动方式

```bash
# 1. 复制环境变量
cp .env.example .env
# 编辑 .env，填写 APP_SECRET（至少 32 位）

# 2. 安装依赖（见上方修复方案）

# 3. 初始化数据库
npx prisma migrate deploy
# 或开发环境用
npx prisma migrate dev

# 4. 创建管理员
npm run create-admin -- --username admin --password "your-password"

# 5. 启动开发服务
npm run dev
```

### Docker 启动

```bash
docker compose up -d
# 然后进容器创建管理员
docker compose exec app npm run create-admin -- --username admin --password "your-password"
```

---

## 11. 环境变量

```env
DATABASE_URL="file:../data/data.db"
APP_SECRET="至少32位随机字符串"     # 用于 AES-256-GCM 密钥派生
TAVILY_API_KEY=""                   # 可选，不填则 web search 禁用
NEXT_PUBLIC_APP_NAME="Compare"      # 可选，UI 显示名称
ADMIN_USERNAMES=""                  # 可选，逗号分隔的管理员用户名
```

生成 APP_SECRET：
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
