# 多模型对比聊天平台 · 设计文档

| | |
|--|--|
| **状态** | Draft (Brainstorming Complete) |
| **日期** | 2026-04-26 |
| **作者** | Owner + Claude Code 协同设计 |
| **范围** | v1（首发版本）完整设计 |

## 1. 概述

一个自部署的 Web 应用，让用户和少数（2–10 人）受邀朋友能够：

1. 用自己的 API key 调用 OpenAI、Anthropic、Google、DeepSeek 等主流大模型；
2. 通过自定义 OpenAI 兼容端点接入第三方聚合平台、国内厂商或本地推理服务；
3. **同时向多个选定的模型发送同一问题**，在杂志风的对比界面中并排查看流式回答；
4. 保持共享上下文进行多轮对话——每一轮追问都会广播给所有当前选中的模型；
5. 支持图片 / PDF 上传（解题、文档分析）、KaTeX 数学公式渲染、Markdown + 代码高亮；
6. 通过统一的"联网搜索"工具让模型在需要时检索网页内容。

主要使用场景：解题、写代码、分析文档写报告、多模型横向比较。

## 2. 受众与范围

### 受众

- **管理员（owner）**：1 人，部署并维护实例，发放邀请码。
- **受邀朋友**：2–10 人。每人自备各 provider 的 API key。

### 范围（v1 包含）

- 邀请码注册 + 用户名密码登录
- 每用户加密存储自己的 API key（多个 provider、可命名）
- 内置主流商业模型 + 自定义 OpenAI 兼容端点
- 内置端点可被用户覆盖（用于不同套餐如 MiniMax Coding 等不同 URL）+ "恢复默认" 按钮
- 模型 logo 系统（内置 SVG + 自定义上传）
- 多模型并发流式输出（每模型一条 SSE）
- 共享上下文多轮对话
- 中途加 / 删模型，并自动**补播历史**（可跳过，可估价）
- 动态卡片布局，三种视图（columns / rows / tabs）可切换
- 单卡操作：停止 / 重新生成 / 复制
- 元数据：耗时、首 token 延迟、token 数、估价
- KaTeX 数学公式 + 代码高亮（shiki）+ Markdown 渲染
- 图片 / PDF 上传，按 provider 能力适配多模态
- 系统提示（system prompt）可设、参数可调（temperature / max_tokens / top_p）
- 联网搜索工具（统一接 Tavily，作为内置 tool 给所有模型）
- 明暗主题切换
- 会话历史持久化，左侧栏可见列表
- Editorial / 杂志风视觉方向

### 非目标（v1 不做）

| 项 | 原因 |
|--|--|
| 公开注册 / 多租户 | 仅小圈子使用 |
| 团队 / 组织 / 角色权限 | 用户都是平级朋友 |
| 用量计费 / 配额 | BYO key，每人自负 |
| 服务端 RAG / 向量库 | v1 用模型原生上下文足够 |
| MCP / 用户自定义 skill | 复杂度过高，留 v3 |
| 工具调用扩展（除联网外） | v1 仅 web search；fetch / 计算器 / Python 沙箱留 v2 |
| 多机部署 / HA | 单容器够用 |
| 移动 App | 响应式 Web 即可 |
| 高级监控（OTEL / Prometheus） | pino → stdout 即可 |

## 3. 关键决策摘要

| 维度 | 决策 | 理由 |
|--|--|--|
| 部署形态 | 单 Docker 容器 + Compose | 一台 VPS 即可，文件挂载备份方便 |
| 框架 | Next.js 14+ App Router 全栈 | 前后端一体，最少配置 |
| LLM 抽象 | Vercel AI SDK v5 | 内置多 provider、流式、tool 调用、多模态统一 |
| 数据库 | SQLite + Prisma | 单文件、10 人规模够用 |
| 实时通信 | SSE（每 track 独立流） | 比 WebSocket 简单，浏览器并发够用 |
| 认证 | 邀请码 + 用户名/密码 + 服务端 Session | 无 SMTP 依赖、最低摩擦 |
| API key 加密 | AES-256-GCM（key 派生自 `APP_SECRET` env） | DB 泄露不直接暴露 key |
| 联网搜索后端 | Tavily（admin 配置一个 key） | 统一搜索源，所有模型走同一 tool |
| 视觉风格 | Editorial / 杂志风（明暗双主题） | 区别于"千篇一律的 AI 聊天 UI"，适合长文阅读 |

## 4. 系统架构

```
┌──────────────────────────────────────────────────────────┐
│ Layer 1 · 浏览器                                          │
│   对比视图 · 会话/设置 · 流式渲染 (KaTeX/shiki/markdown)   │
└──────────────────────────────────────────────────────────┘
                       ↓ HTTPS · SSE · multipart
┌──────────────────────────────────────────────────────────┐
│ Layer 2 · Next.js 14 应用（单进程）                       │
│   ┌────────────────────────┬───────────────────────────┐ │
│   │ 前端 RSC + Client       │ API Routes                │ │
│   │ Tailwind / useChat /    │ /api/chat/[trackId]/stream│ │
│   │ react-markdown / KaTeX  │ /api/keys, /api/upload    │ │
│   └────────────────────────┴───────────────────────────┘ │
│   ┌──────────────────────────────────────────────────┐   │
│   │ 核心抽象：Vercel AI SDK Provider 层 (streamText)  │   │
│   │ OpenAI / Anthropic / Google / DeepSeek / Custom  │   │
│   └──────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────┘
                       ↓ 文件 IO · HTTPS
┌──────────────────────────────────┬───────────────────────┐
│ Layer 3a · 本地存储               │ Layer 3b · 外部       │
│  SQLite (data.db) · 上传文件     │  各厂商 LLM API       │
│  user logos · 备份               │  Tavily Search API    │
└──────────────────────────────────┴───────────────────────┘
```

## 5. 数据模型（Prisma Schema）

```prisma
// 认证
User {
  id            String   @id @default(cuid())
  username      String   @unique
  passwordHash  String
  displayName   String?
  isAdmin       Boolean  @default(false)
  createdAt     DateTime @default(now())
  invitedBy     String?
  apiKeys       ApiKey[]
  conversations Conversation[]
}

Invitation {
  id        String   @id @default(cuid())
  code      String   @unique
  createdBy String
  usedBy    String?
  expiresAt DateTime?
  createdAt DateTime @default(now())
}

Session {
  id        String   @id @default(cuid())
  userId    String
  expiresAt DateTime
  createdAt DateTime @default(now())
}

// API Key 管理
ApiKey {
  id           String   @id @default(cuid())
  userId       String
  providerId   String   // "openai" | "anthropic" | ... | "custom-{cuid}"
  label        String
  encryptedKey String   // AES-256-GCM base64
  baseUrl      String?  // null = 用 catalog 默认；非 null = 覆盖
  logoPath     String?  // null = 用 catalog logo；非 null = 自上传
  capabilities String?  // JSON {"vision":bool,"tools":bool,"streaming":bool}
  createdAt    DateTime @default(now())
  @@index([userId])
}

// 会话
Conversation {
  id              String   @id @default(cuid())
  userId          String
  title           String
  systemPrompt    String?  @default("")
  enableWebSearch Boolean  @default(false)
  layoutMode      String   @default("columns") // "columns" | "rows" | "tabs"
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  tracks          ConversationTrack[]
  turns           ConversationTurn[]
  @@index([userId, updatedAt])
}

ConversationTrack {
  id             String   @id @default(cuid())
  conversationId String
  providerId     String
  modelName      String
  apiKeyId       String?  // SetNull 当 ApiKey 删除
  temperature    Float?
  maxTokens      Int?
  topP           Float?
  colorHue       Int      // 0-360 卡片色带
  orderIdx       Int
  createdAt      DateTime @default(now())
  messages       TrackMessage[]
  @@index([conversationId])
}

ConversationTurn {
  id             String   @id @default(cuid())
  conversationId String
  idx            Int
  content        String
  attachmentIds  String   // JSON array of UploadedFile.id
  createdAt      DateTime @default(now())
  @@unique([conversationId, idx])
}

TrackMessage {
  id              String   @id @default(cuid())
  trackId         String
  turnIdx         Int
  status          String   // "pending" | "streaming" | "done" | "error" | "stopped" | "skipped"
  content         String   // 累积文本
  startedAt       DateTime?
  firstTokenAt    DateTime?
  finishedAt      DateTime?
  promptTokens    Int?
  completionTokens Int?
  errorMessage    String?
  toolCalls       String?  // JSON
  @@unique([trackId, turnIdx])
  @@index([trackId])
}

UploadedFile {
  id        String   @id @default(cuid())
  userId    String
  filename  String
  mimeType  String
  sizeBytes Int
  path      String
  createdAt DateTime @default(now())
  @@index([userId])
}
```

**关键设计点：**

1. **三表会话模型**：`Conversation` ← `ConversationTurn`（共享，每轮用户输入只存一份）+ `ConversationTrack` ← `TrackMessage`（每模型每轮各一条）。
2. **API key 永不明文落库**：进库前 AES-256-GCM 加密；密钥派生自 `APP_SECRET`。
3. **附件挂在 turn 上**：所有 track 共享，不重复存。
4. **删除 ApiKey 走 SetNull**：保留历史可读，UI 提示"该 key 已删除"。
5. **`baseUrl` 对所有 provider 生效**：null = 用 catalog 默认；非 null = 覆盖。

## 6. 对比执行流程

### 一次提问的端到端流程

```
[Browser]                      [Next.js]                        [外部 Provider]

POST /api/conversations/{id}/turn
  body: { content, attachmentIds, modelTrackIds }
  ────────────────────────────►
                                 1. 写入 ConversationTurn (idx=N)
                                 2. 为每个 track 创建 TrackMessage(status=pending)
                                 3. 返回 turnIdx
  ◄────────────────────────────

并发开 N 条 SSE：
  GET /api/chat/{trackId}/stream?turnIdx=N
  ────────────────────────────►
                                 a. 取 track 配置 + 解密 key
                                 b. 拼装该 track 的完整 messages
                                    (system + 历史 turns + 该 track 历史
                                     responses + 当前 turn + 附件)
                                 c. ai.streamText({ model, messages, tools })
                                                                  ─────────►
                                                                            (生成 tokens)
                                                                  ◄─────────
                                 d. SSE event: text-delta / tool-call / finish
  ◄── data: {"delta":"..."} ────
  ...
                                 e. 流结束：UPDATE TrackMessage
                                    (status, content, tokens, 时间)
  ◄── data: {"done": true} ─────
```

### 关键规则

1. **分两步：先建 turn 再开流**——前端拿到 `turnIdx` 后并发开 SSE，便于断流恢复（v1 简化版：刷新后保留已完成内容，未完成标记为中断；v2 自动续传）。
2. **N 条独立 SSE**——一卡卡死不影响其他；浏览器同源并发上限 6 个，4–5 模型对比内不会触顶。
3. **每 track 的 messages 拼装**：
   - System message：`Conversation.systemPrompt`
   - User messages：所有 turns 按 idx 顺序
   - Assistant messages：**仅该 track 的** `TrackMessage.content`（按 turnIdx，跳过 pending）
   - 即"每模型只看到自己跟用户的对话"——共享上下文≠共享回答
4. **加模型补播**：见下节。
5. **联网搜索 tool**：见 §9。
6. **多模态**：AI SDK 统一 `{ type:"image" | "file", ... }` 块；按 provider 能力清单决定走原生或抽文本。
7. **错误处理**：每 track 独立——catch 后写 `errorMessage`，发 SSE `error` 事件，UI 显示重试按钮（仅重试该 track）。
8. **超时**：单 track 默认 120s，超时算错误。
9. **主动停止**：`POST /api/chat/{trackId}/stop` → 服务端 `AbortController` 中止 → status="stopped"。
10. **标题自动生成**：第 1 轮回答完成后，挑最便宜的可用模型异步生成 ≤12 字标题写回 `Conversation.title`。

### 加 / 删模型与历史补播

**触发**：用户点 "+ 模型"，或在已有 track 上换 key/model。

**服务端流程**（`POST /api/conversations/{id}/tracks/{trackId}/backfill`）：
1. 创建 `ConversationTrack` 后，为每个 historical `ConversationTurn` 顺序创建 `TrackMessage(status=pending)`。
2. **串行**循环每个 turn（同一 track 内，本轮要看到自己上轮的回答）：
   - 取该 turn 的完整 messages（含该 track 已生成的历史回答）；
   - 调 `streamText`，服务端聚合 + 转发；
   - 写回 `TrackMessage`。
3. 通过一条 SSE 推送：`backfill-turn` / `backfill-progress` / `backfill-done` 事件。

**前端表现**：
- 新模型卡片立刻在所有历史 turn 行里出现，灰底 + 进度条占位；
- 一条 SSE 路由事件到对应卡片，逐 token 流式渲染（"魔法感"）；
- 顶部显示 "📚 正在补播 GPT-4o · 3/5"，可"跳过补播"——剩余 turn 标记为 status="skipped"。
- **成本提示**：加模型对话框显示"此操作将向 X 发送约 N 轮历史，预计消耗 ~$Y"。

**单 track 补播失败**：停在该 turn，前面保留，后面 skipped；提供"重试该轮"按钮；不阻塞其他 track。

**v2 优化**：相同 provider/model 的多 track 复用 prompt 缓存（Anthropic / Gemini 支持）。

## 7. 前端结构

### 路由

```
/login                       邀请码 + 用户名/密码登录
/                            重定向：有会话 → 最近一个；无会话 → /new
/new                         空白会话（首次问句后才落库）
/c/[conversationId]          核心页面
/settings/keys               API key CRUD
/settings/profile            用户名/显示名/密码
/admin                       仅 admin：邀请码 + 用户列表 + Tavily key
```

### API 路由

```
POST   /api/auth/login
POST   /api/auth/logout
POST   /api/auth/register-with-invite
GET/POST/PATCH/DELETE /api/keys
POST   /api/keys/[id]/logo                上传自定义 logo
POST   /api/upload                        → UploadedFile.id
GET    /api/conversations                 列表
POST   /api/conversations                 新建（含初始 tracks）
PATCH  /api/conversations/[id]            标题、systemPrompt、enableWebSearch、layoutMode
DELETE /api/conversations/[id]
POST   /api/conversations/[id]/tracks     加模型（中途）→ 触发 backfill
DELETE /api/conversations/[id]/tracks/[trackId]
POST   /api/conversations/[id]/turn       提交一轮
GET    /api/chat/[trackId]/stream?turnIdx=N            SSE 流式生成
POST   /api/chat/[trackId]/regenerate?turnIdx=N
POST   /api/chat/[trackId]/stop?turnIdx=N
GET    /api/conversations/[id]/tracks/[trackId]/backfill   SSE 补播流
POST   /api/admin/invitations
GET    /api/admin/users
PATCH  /api/admin/settings                Tavily key 等
```

### 主聊天页布局（Editorial 风格）

- **顶部条**：刊号风标题、4 个胶囊按钮（联网开关 / System Prompt / Layout / + 模型）。
- **侧栏**（200px，米白底）：会话列表，下方用户菜单（API key 入口）。
- **主区**：
  - 用户发言：黑色左边框引文样式；
  - 模型卡片网格：随选中模型数自适应（1 铺满、2 并列、3+ bento）；
  - 卡片：左上角 logo + `01 / GPT-4o` 标签 + 顶部 3px 色带；Georgia 衬线渲染回答；底部元数据条（⏱ ↑ ↓ $）；操作按钮（停止/重生成/复制/删除该 track）；工具调用提示条（黄色，"🔍 正在搜索：…"）。
- **底部 composer**：附件芯片 + 输入框 + 发送按钮（⌘/Ctrl+Enter）。

### 关键 React 组件

```
<AppShell>
  <ConversationList>
  <ConversationView>
    <ConversationHeader>
    <SystemPromptDrawer>
    <ModelPicker>             "+ 模型" 弹层（多选 + provider/key 选择）
    <TurnList>
      <UserTurn>
      <ModelGrid layoutMode>  根据 columns/rows/tabs 排列
        <ModelCard>
          <ModelLogo>         内置 SVG / 自定义上传 / fallback
          <StreamingContent>  useChat / SSE 实时
          <MarkdownRenderer>  react-markdown + remark-math + rehype-katex + shiki
          <ToolCallStrip>
          <CardActions>
          <CardFooter>        耗时 / token / 估价
    <Composer>
      <AttachmentChips>
      <FileUploadButton>
```

### 视觉系统

- **配色**：
  - 亮色：底 `#faf8f3`、卡片 `#fff`、文 `#1a1a1a`、引文边 `#1a1a1a`、点缀红 `#c85a3f`
  - 暗色：底 `#1a1612`、卡片 `#241f1a`、文 `#f0e8d8`、点缀红 `#e87a5f`
- **字体**：
  - 衬线（标题、回答正文）：Georgia / "Source Serif Pro"
  - 无衬线（UI 标签、按钮）：Inter
  - 等宽（代码、URL）：JetBrains Mono
- **色带**：每 track 一个色相（colorHue），饱和度/明度配方固定，确保跟主题协调。
- **动效**：
  - 流式 token 时：尾随光标闪烁；
  - 状态点：脉冲（streaming）、恒亮（done）、闪烁（error）；
  - 加模型：卡片从右淡入。
- **主题切换**：跟随系统 / 明 / 暗 三态，写 localStorage。

### 键盘快捷键

- `⌘/Ctrl+Enter` 发送
- `⌘/Ctrl+K` 模型选择器
- `⌘/Ctrl+/` 切换布局
- `⌘/Ctrl+B` 切换侧栏

## 8. Provider 集成

### Provider Catalog（静态 JSON）

```ts
// lib/provider-catalog.ts
{
  id: "openai",
  name: "OpenAI",
  defaultBaseUrl: "https://api.openai.com/v1",
  logoPath: "/logos/openai.svg",
  keyHint: "sk-...",
  models: [
    { name: "gpt-4o", label: "GPT-4o", vision: true, pricing: { in: 2.5, out: 10 } },
    { name: "gpt-4o-mini", label: "GPT-4o mini", vision: true, pricing: { in: 0.15, out: 0.6 } },
    { name: "o1-mini", label: "o1 mini", vision: false, pricing: { in: 3, out: 12 } },
  ],
},
{
  id: "anthropic",
  name: "Anthropic",
  defaultBaseUrl: "https://api.anthropic.com",
  logoPath: "/logos/anthropic.svg",
  models: [
    { name: "claude-3-5-sonnet-20241022", label: "Claude 3.5 Sonnet", vision: true, pricing: { in: 3, out: 15 } },
    { name: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku", vision: false, pricing: { in: 0.8, out: 4 } },
  ],
},
{
  id: "minimax",
  name: "MiniMax",
  defaultBaseUrl: "https://api.minimaxi.com/v1",
  logoPath: "/logos/minimax.svg",
  alternativeEndpoints: [
    { label: "MiniMax 标准", url: "https://api.minimaxi.com/v1" },
    { label: "MiniMax Coding 套餐", url: "<由 owner 配置>" },
  ],
  models: [...],
},
// 同类还有：google / deepseek / moonshot / zhipu / alibaba / baichuan / 01ai / bytedance
// 兜底：custom（OpenAI 兼容）
```

### Provider 解析工厂

```ts
// lib/providers.ts
export function resolveModel(track: ConversationTrack, decryptedKey: string) {
  const baseUrl = track.apiKey.baseUrl ?? catalog[track.providerId].defaultBaseUrl;
  switch (track.providerId) {
    case "openai":
      return createOpenAI({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    case "anthropic":
      return createAnthropic({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    case "google":
      return createGoogleGenerativeAI({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    case "deepseek":
      return createDeepSeek({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
    default: // 国内厂商或 custom-* 都走 OpenAI 兼容
      return createOpenAI({ apiKey: decryptedKey, baseURL: baseUrl })(track.modelName);
  }
}
```

### 自定义端点 / 第三方平台

**用途**：OpenRouter、SiliconFlow、Together.ai、Groq、Fireworks、企业网关、本地（Ollama / vLLM / LM Studio）等。

**添加表单**：
```
Provider:    [ Custom (OpenAI compatible) ▾ ]
Label:       [ OpenRouter ]
Base URL:    [ https://openrouter.ai/api/v1 ]
API Key:     [ sk-or-... ]
能力勾选：    [✓] vision  [✓] tools  [✓] streaming
Logo:        [ ⊕ 上传 ]   或保持 fallback（首字方块）
说明（可选）
```

**模型选择**：
- 多数第三方支持 `GET /v1/models`——保存端点后**自动拉取一次**填下拉；
- 失败回退手动输入；
- 用户可"收藏" `provider+model` 组合到顶部（v1 localStorage，v2 同步 DB）。

### 内置 Provider 端点覆盖（关键修订）

- `ApiKey.baseUrl` 字段对**所有** provider 生效：null = catalog 默认；非 null = 覆盖。
- 添加/编辑 API key 表单：
  - 端点输入框带 placeholder（默认 URL 灰字）；
  - 若 catalog 提供 `alternativeEndpoints`，给一组快选按钮；
  - **"↻ 恢复默认"按钮**：清空 `baseUrl`（落库写 null），输入与默认完全一致时也存 null。
- 用例：MiniMax 用户买了 Coding 套餐，端点不同 → 编辑 key，把 baseUrl 改成 Coding 端点，未来 catalog 默认升级也不影响。

### Logo 系统

- **内置**：`public/logos/{providerId}.svg`，每家提供单色（默认）+ 彩色（hover）两版。
- **自定义**：`POST /api/keys/[id]/logo` → PNG/SVG/JPG ≤ 256KB → resize 64×64 → 存 `data/logos/{userId}/{apiKeyId}.{ext}` → 写 `ApiKey.logoPath`。
- **fallback**：用 label 首字 + 由 hash 决定的色块（杂志风：黑底白字方块）。
- **展示**：模型卡左上 14px、模型选择器 16px、设置页 32px。

## 9. 联网搜索（统一 Tool）

```ts
// lib/tools/web-search.ts
export const webSearchTool = tool({
  description: "Search the web for up-to-date information...",
  parameters: z.object({
    query: z.string(),
    maxResults: z.number().min(1).max(10).default(5),
  }),
  execute: async ({ query, maxResults }) => {
    const apiKey = await getTavilyKey(); // env or DB-overridden by admin
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: apiKey, query, max_results: maxResults }),
    });
    const data = await res.json();
    return data.results.map(r => `### ${r.title}\n${r.url}\n${r.content}`).join("\n\n");
  },
});
```

调用：
```ts
streamText({
  model: resolveModel(track, key),
  messages,
  tools: conversation.enableWebSearch ? { webSearch: webSearchTool } : undefined,
  maxSteps: 5, // 最多多轮工具调用
});
```

**好处**：所有 provider 通过 AI SDK 共用 tool 协议，OpenAI/Anthropic/Google 各家差异由 SDK 消化。

**Tavily 限额**：
- 免费版 1000 次/月（小圈子够用）；
- 服务端按月计数（`UsageMetric` 简单一表，v1）；
- 80% 预警（管理员页提示，邮件可选）；
- 超额：tool 返回错误字符串，模型告知用户搜索失败。

## 10. 多模态适配

AI SDK 统一格式：
```ts
{ role: "user", content: [
  { type: "text", text: "这道题怎么做？" },
  { type: "image", image: <Buffer | URL> },
]}
```

PDF：
- **原生支持的 provider**（Anthropic、Google）：`{ type: "file", data, mediaType: "application/pdf" }`；
- **不支持**（OpenAI 部分模型、DeepSeek 等）：服务端用 `pdf-parse` 抽文本，作为 text 块。

能力清单（来自 `provider-catalog`）：
- 模型选择器中：附件支持图标灰显于不支持视觉的模型；
- 发送时：若选了不支持视觉的 model，给 toast 提示让用户取消勾选或移除附件（默认前者，避免静默不一致）。

## 11. 加密 / Session / 密钥管理

```ts
// lib/crypto.ts
const SECRET = process.env.APP_SECRET;
const KEY = scryptSync(SECRET, "compare-salt", 32);

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", KEY, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}
```

**Session**：
- `bcrypt(cost=10)` 哈希密码；
- 登录签发 `Session` 记录，cookie `cmpr_session`，HttpOnly + Secure（生产）+ SameSite=Lax，30 天；
- `middleware.ts` 拦截校验。

**Admin**：
- `User.isAdmin` 字段；
- 首位注册的 owner 自动 admin，或 `ADMIN_USERNAMES` env 指定。

**APP_SECRET 备份警示**：
- 换 secret 会导致已存 key 解密失败；
- 文档明示"务必备份 .env"；
- v2 提供"导出/导入 keys" 应急。

## 12. 部署

### Dockerfile（关键步骤）

```dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN corepack enable && pnpm prisma generate && pnpm build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
EXPOSE 3000
CMD ["node", "server.js"]
```

### docker-compose.yml

```yaml
services:
  app:
    build: .
    ports: ["3000:3000"]
    env_file: .env
    volumes:
      - ./data:/app/data
    restart: unless-stopped
```

### 首次启动

```bash
cp .env.example .env       # 编辑：APP_SECRET / SESSION_SECRET / TAVILY_API_KEY / ADMIN_USERNAMES
docker compose up -d
docker compose exec app pnpm prisma migrate deploy
docker compose exec app pnpm tsx scripts/create-admin.ts
```

### 推荐反向代理

```caddyfile
compare.example.com {
  reverse_proxy localhost:3000
}
```
Caddy 自动签 Let's Encrypt。

### 环境变量

```
DATABASE_URL=file:./data/data.db
APP_SECRET=<32 字节 base64>
SESSION_SECRET=<32 字节 base64>
TAVILY_API_KEY=tvly-xxx
ADMIN_USERNAMES=alice,bob
NEXT_PUBLIC_APP_NAME=Compare
```

### 备份

`scripts/backup.sh` 拷贝 `data/data.db` 到 `data/backups/{ts}.db`，cron 每日。

## 13. 测试策略

| 层 | 工具 | 覆盖 |
|--|--|--|
| 单元 | Vitest | crypto / providers / message-builder / web-search / pricing / logo-resolver |
| 集成 | Vitest + Prisma test DB | 邀请注册流、key CRUD（加密往返）、turn → SSE → DB（mock provider）、backfill 串行/失败/跳过、删除 ApiKey 后降级 |
| E2E | Playwright | 视觉回归（320/768/1440 三断点 × 明暗双主题）、关键流程（登录→加 key→选 2 模型→发问→看流→加第 3 模型→看 backfill→切布局）、可访问性（axe-core） |

**测试基础设施**：
- `lib/providers.ts` 内置一个 `mock-provider`（仅在 `NODE_ENV=test` 注册），返回固定流式 token、可注入错误、可模拟 tool call——E2E 与集成测试用。

**覆盖率目标**：80%（按全局 `testing.md` 规则）。

## 14. 安全

- 无硬编码密钥（全部 env / DB / 用户输入）
- 所有 API 路由用 Zod 校验输入
- Prisma 全参数化（无 SQL 注入面）
- XSS：react-markdown 默认转义；KaTeX/shiki 受信组件；用户输入字段渲染时 escape
- CSRF：Server Actions 自带；其他 mutation API same-origin + 自定义 header
- 认证：所有 `/api/*` 除 auth 外都校验 session
- 速率限制：基于 userId 的 in-memory token bucket（30 turn/分钟），超返 429
- 错误消息：4xx 友好文案；5xx "Internal error" + 服务端日志带细节

## 15. 监控 / 日志

v1 极简：
- `pino` JSON 日志 → stdout（`docker logs`）
- 关键事件：登录、key 操作、provider 错误、tool 调用、backfill 完成
- 不接 Sentry / OTEL（朋友圈规模用不上）

## 16. 已知风险与开放问题

| 风险 | 缓解 |
|--|--|
| AI SDK 各家 provider 升级节奏不同步 | 锁定 SDK 版本；CI 跑 mock-provider；版本升级在分支测试 |
| Tavily 免费额度耗尽 | 80% 预警；admin 可换其他搜索后端（Brave/Serper）—— v1 仅 Tavily，接口已留 |
| 国内 provider catalog 滞后 | 模型清单只在前端展示，用户可手动输 modelName 兜底 |
| 浏览器同源 SSE 并发上限（Chrome 6） | 4–5 模型对比内不会触顶；若用户选 7+ 模型，前端给提示并建议分批 |
| APP_SECRET 丢失 → key 全部失效 | 文档强警示；v2 实现 keys 的导入导出 |
| 大附件（>10MB PDF）抽文本慢 / OOM | v1 上传上限 10MB；超限提示用户 |
| 多模型同时调用 → 用户费用突然飙升 | 卡片底部显示估价；"+ 模型" 与 backfill 弹层显示预估总费 |
| 杂志风暗色模式色彩调和困难 | 前期专门做暗色 token 设计审稿；视觉验收前不放发布 |

## 17. 未来路线

- **v1.1**：keys 导入/导出、Tavily 用量页、Anthropic/Gemini prompt 缓存复用。
- **v2**：多模态扩展（音频/视频）、对话导出（MD/JSON）、最佳回答投票统计、prompt 模板库、多搜索后端切换。
- **v3**：固定 skill（fetch URL / 计算器 / Python 沙箱）、对话分支（fork 单模型继续）。
- **v4**：MCP / 用户自定义 skill；多机部署。
