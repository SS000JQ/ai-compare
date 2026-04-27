 ---
  # Codex 项目接手执行说明：Multi-Model AI Compare App

  ## 0. 你的角色

  你是接手本项目的高级全栈 coding agent。

  你的任务不是只输出代码片段，而是：

  1. 真实读取仓库
  2. 修改项目文件
  3. 安装必要依赖
  4. 执行 Prisma migration
  5. 运行测试
  6. 修复失败
  7. 运行 production build
  8. 构建 Docker
  9. 提交 Git commit
  10. 最终给出清晰完成报告

  如果项目当前某些前置功能没有真实落地，不要假设它们已经完成；请先检查实际仓库状态，再补齐缺失部分。

  ---

  ## 1. 项目路径

  项目位于：

  ```bash
  D:/idea-create/AI

  请先进入项目目录：

  cd D:/idea-create/AI

  ---
  2. 项目目标

  构建一个自托管、多模型 AI 对比 Web 应用，用于自己和几个朋友使用。

  核心功能：

  - 每个用户自带 API Key
  - API Key 加密存储
  - 支持 OpenAI、Anthropic、Google Gemini、DeepSeek
  - 支持国内模型供应商：
    - Moonshot / Kimi
    - MiniMax
    - 智谱 GLM
    - 阿里通义 DashScope / Qwen
  - 支持自定义 OpenAI-compatible endpoint
  - 支持单模型聊天
  - 支持多模型并发对比
  - 支持共享上下文多轮对话
  - 支持中途添加模型，并对新模型回放历史对话
  - 支持图片/PDF 上传
  - 支持 Markdown、KaTeX 数学公式、Shiki 代码高亮
  - 支持 Tavily Web Search 工具
  - 支持 Docker 单容器部署
  - 使用 SQLite 作为数据库

  目标用户不是公开 SaaS，而是私人/小圈子使用，因此可以优先保证简单可靠、自托管、易部署。

  ---
  3. 技术栈和版本约束

  必须遵守以下约束。

  3.1 Framework

  - Next.js 14 App Router
  - TypeScript
  - React
  - Server Components + Route Handlers

  3.2 AI SDK

  项目必须使用 Vercel AI SDK v4。

  必须固定/兼容以下版本：

  ai@^4
  @ai-sdk/openai@^1
  @ai-sdk/anthropic@^1
  @ai-sdk/google@^1
  @ai-sdk/deepseek@^0.2

  3.3 AI SDK v4 streaming API 强制要求

  必须使用 v4 的 stream part shape：

  if (part.type === "text-delta") {
    assistantContent += part.textDelta;
  }

  不要使用 AI SDK v5 的写法：

  // 错误：这是 v5 形态，不要使用
  if (part.type === "text") {
    assistantContent += part.text;
  }

  所有 streamText() / fullStream 相关代码都必须按 v4 实现。

  3.4 Database

  - Prisma 6
  - SQLite
  - 数据库文件位于：

  data/data.db

  .env 中：

  DATABASE_URL="file:../data/data.db"

  注意：Prisma SQLite 路径相对于 prisma/schema.prisma 解析，所以这里是 ../data/data.db。

  3.5 Validation

  - 使用 zod@^3
  - 不要升级到 Zod v4，因为 AI SDK v4 相关依赖可能要求 Zod v3。

  3.6 Testing

  - Vitest
  - Playwright
  - Coverage 目标：
    - lines >= 80
    - functions >= 80
    - statements >= 80
    - branches >= 75

  如果当前项目已有覆盖率配置，请保持或修复，不要随意降低阈值。

  3.7 Deployment

  - 单 Docker container
  - SQLite volume
  - Docker Compose
  - 启动时能完成必要 migration/generate
  - 提供 .env.example
  - 提供 README 部署说明

  ---
  4. 当前已知项目背景

  项目此前已经有设计文档和计划文档：

  docs/superpowers/specs/2026-04-26-multi-model-compare-design.md
  docs/superpowers/plans/2026-04-26-multi-model-compare-plan.md

  请务必读取这些文件。

  项目此前已有或计划已有：

  - prisma/schema.prisma
  - lib/db.ts
  - vitest.config.ts
  - playwright.config.ts
  - app/layout.tsx
  - .env
  - .gitignore
  - .prettierignore

  但不要假设 M1/M2 已全部真实落地。请先检查实际文件状态。

  ---
  5. 开始前必须执行的检查

  在动手修改前，请执行并记录结果：

  git status

  读取并检查：

  package.json
  prisma/schema.prisma
  .env
  .env.example
  lib/
  app/
  tests/
  docs/superpowers/plans/2026-04-26-multi-model-compare-plan.md
  docs/superpowers/specs/2026-04-26-multi-model-compare-design.md

  请确认：

  1. 当前 Next.js 版本
  2. 当前 Prisma 版本
  3. 当前 AI SDK 版本
  4. 当前 Zod 版本
  5. 当前测试脚本
  6. 当前 build 是否能运行
  7. M1/M2 哪些功能已存在，哪些缺失

  不要盲目覆盖已有实现。优先复用现有代码。

  ---
  6. 必须完成的 Milestones

  如果某个 milestone 已经真实完成且测试通过，可以只做校验和必要修复。

  如果缺失，请补齐。

  ---
  M1：Auth & API Keys

  目标

  完成用户认证、邀请码注册、session、管理员初始化、API Key 加密保存和管理。

  必须实现

  1. AES-256-GCM 加密模块

  文件建议：

  lib/crypto.ts
  tests/unit/crypto.test.ts

  要求：

  - 使用 AES-256-GCM
  - 随机 IV
  - auth tag
  - 密文格式带版本，例如：

  v1:<iv>:<authTag>:<ciphertext>

  - APP_SECRET 缺失时 fail fast
  - 同一明文每次加密结果不同
  - 解密失败时不要泄露内部错误细节
  - 测试覆盖：
    - 正常加密解密
    - 同明文不同密文
    - malformed ciphertext
    - 错误 APP_SECRET 无法解密
    - 空 secret 拒绝

  2. Prisma models

  至少需要：

  model User
  model Invitation
  model Session
  model ApiKey

  要求：

  - User.username unique
  - Session tokenHash unique
  - ApiKey 归属 user
  - ApiKey.encryptedKey 存密文
  - ApiKey 支持 providerId / label / baseUrlOverride
  - 删除用户时 cascade 删除关联资源

  3. Auth helpers

  建议文件：

  lib/auth.ts

  能力：

  - createInvitation
  - registerWithInvite
  - login
  - getSessionUser
  - logout

  要求：

  - 密码用 bcryptjs hash
  - session token 只明文给 cookie
  - 数据库存 tokenHash
  - 邀请码只能用一次
  - 支持管理员创建邀请码

  4. Cookie helpers

  建议文件：

  lib/session-cookie.ts
  middleware.ts

  Cookie 必须：

  httpOnly: true
  sameSite: "lax"
  secure: process.env.NODE_ENV === "production"
  path: "/"

  5. Routes

  至少：

  app/api/auth/login/route.ts
  app/api/auth/logout/route.ts
  app/api/auth/register-with-invite/route.ts

  要求：

  - 使用 zod 校验输入
  - 统一 API response envelope：

  {
    success: boolean;
    data: unknown | null;
    error: string | null;
  }

  6. Pages

  至少：

  app/login/page.tsx
  app/register/page.tsx
  app/settings/page.tsx

  7. Admin bootstrap

  建议：

  scripts/create-admin.ts

  命令：

  npm run create-admin -- --username admin --password "your-password"

  要求：

  - 如果用户不存在，创建 admin
  - 如果用户已存在且不是 admin，升级为 admin
  - 如果已存在 admin，不覆盖密码

  8. API Key CRUD

  建议：

  lib/keys.ts
  app/api/keys/route.ts
  app/api/keys/[id]/route.ts

  能力：

  - list keys
  - create key
  - update key
  - delete key
  - internal decrypt for provider resolver

  安全要求：

  - list 不返回 encryptedKey
  - list 不返回 decrypted apiKey
  - route 查询必须带 userId
  - delete/update 不允许操作他人 key
  - 解密只允许内部 provider resolver 使用

  9. Tests

  至少：

  tests/unit/crypto.test.ts
  tests/integration/auth.test.ts
  tests/integration/auth-routes.test.ts
  tests/integration/keys.test.ts
  tests/integration/key-routes.test.ts

  ---
  M2：Single-Model Chat

  目标

  完成单模型聊天闭环，为后续多模型对比打基础。

  必须实现

  1. Provider catalog

  建议：

  lib/providers/catalog.ts

  必须包含：

  - OpenAI
  - Anthropic
  - Google Gemini
  - DeepSeek
  - Moonshot / Kimi
  - MiniMax
  - 智谱 GLM
  - 阿里通义 DashScope
  - custom OpenAI-compatible endpoint

  Provider item 至少包括：

  {
    id: string;
    name: string;
    kind: "openai" | "anthropic" | "google" | "deepseek" | "openai-compatible";
    defaultBaseUrl?: string;
    defaultModels: string[];
    supportsVision: boolean;
    supportsPdf: boolean;
    supportsTools: boolean;
    requiresBaseUrlOverride?: boolean;
  }

  2. Provider resolver

  建议：

  lib/providers/resolve.ts

  要求：

  - 根据 userId + providerId + apiKeyId 解密 API Key
  - 使用对应 AI SDK provider
  - OpenAI-compatible 使用 createOpenAI({ apiKey, baseURL })
  - custom endpoint 必须要求 baseUrlOverride
  - 不要泄露 apiKey

  3. Conversation schema

  至少需要：

  model Conversation
  model ConversationTurn
  model ConversationTrack
  model TrackMessage

  设计语义：

  - Conversation：一场对话
  - ConversationTurn：用户每轮输入
  - ConversationTrack：某个模型在该 conversation 下的一条回答轨道
  - TrackMessage：某个 track 下的 user/assistant 消息

  4. Message builder

  建议：

  lib/chat/message-builder.ts

  要求：

  - 构建 system + track 历史消息
  - 每个 model track 保持自己的 assistant history
  - 共享 user turns
  - 过滤 failed/streaming 未完成消息
  - 不要把其他模型 assistant 消息混入当前模型上下文

  5. Single-model SSE route

  建议：

  app/api/chat/single/route.ts

  要求：

  - requireUser
  - zod 校验
  - resolve model
  - streamText
  - fullStream
  - v4 text-delta/textDelta
  - SSE event：
    - meta
    - delta
    - done
    - error
  - 数据落库
  - stream 失败时更新 message status = failed

  6. Minimal Chat UI

  建议：

  app/chat/page.tsx
  app/chat/single-chat-client.tsx

  要求：

  - 选择 provider
  - 选择 API Key
  - 输入 modelId
  - 输入 message
  - 显示流式输出
  - SSE parser 必须处理 chunk 边界，不要简单 chunk.split("\n\n") 后丢掉半包

  7. Tests

  至少：

  tests/unit/provider-catalog.test.ts
  tests/integration/message-builder.test.ts

  如果可以 mock AI SDK stream，则增加 chat route 测试。

  ---
  M3：Multi-Model Compare

  目标

  实现项目核心功能：同一问题并发请求多个模型，每个模型独立流式输出。

  必须实现

  1. API route

  建议：

  app/api/chat/compare/route.ts

  请求体示例：

  {
    conversationId?: string;
    message: string;
    selections: Array<{
      providerId: string;
      modelId: string;
      apiKeyId?: string;
      label?: string;
    }>;
  }

  2. SSE event protocol

  必须稳定定义事件。

  建议：

  event: conversation
  data: { conversationId, turnId }

  event: track-start
  data: { trackId, providerId, modelId, label }

  event: track-delta
  data: { trackId, text }

  event: track-error
  data: { trackId, error }

  event: track-done
  data: { trackId, content }

  event: all-done
  data: { conversationId, turnId }

  要求：

  - 每个 delta 必须带 trackId
  - 一个模型失败不能影响其他模型
  - 后端不能因为一个模型失败而 close 整个 stream
  - 使用 Promise.allSettled 或每个 track 内部 catch
  - controller close 后不要 enqueue
  - 前端 parser 要处理 chunk 边界

  3. 数据库逻辑

  新 conversation：

  - create Conversation
  - create one ConversationTurn for user message
  - create ConversationTrack for each selected model
  - create user TrackMessage for each track
  - create assistant TrackMessage with status streaming
  - stream 完成后更新 assistant message

  已有 conversation follow-up：

  - verify conversation.userId
  - create one ConversationTurn
  - 复用已有 tracks 或根据 selections 补充缺失 tracks
  - 不要每轮重复创建相同 track，除非用户明确新增模型

  4. Frontend UI

  建议：

  app/compare/page.tsx
  components/compare/ModelSelector.tsx
  components/compare/CompareGrid.tsx
  components/compare/ModelCard.tsx
  components/compare/CompareComposer.tsx
  lib/sse/parse.ts

  UI 要求：

  - 可选择多个模型
  - 动态卡片布局
  - 每个卡片显示：
    - provider
    - model
    - status
    - elapsed time
    - streaming answer
    - error if failed
  - 支持 pending / streaming / completed / failed
  - 不要因为一个卡片失败影响其他卡片
  - 响应式布局：
    - 1 个模型：单列
    - 2 个模型：双列
    - 3-4 个模型：网格
    - 更多：可滚动/紧凑布局

  5. Tests

  至少：

  - SSE parser unit test
  - compare route validation test
  - 多模型中一个失败另一个成功的测试
  - 确认 delta 带 trackId
  - 确认一个失败不会导致整个 stream 失败

  ---
  M4：Shared-Context Multi-Turn

  目标

  实现共享上下文多轮对话。

  核心规则

  同一个 Conversation 中：

  - 每轮用户输入是一个 ConversationTurn
  - 所有 selected tracks 都响应该 turn
  - 每个 track 构建上下文时：
    - 使用所有历史 user turns
    - 使用该 track 自己的 assistant messages
    - 不使用其他 track 的 assistant messages

  必须实现

  - follow-up 广播到所有 active tracks
  - 历史消息构建正确
  - 不重复创建已有 tracks
  - Conversation detail 页面能加载历史
  - 用户刷新页面后能恢复 conversation

  Tests

  至少：

  - 两个模型各自 assistant 历史不混淆
  - follow-up 后两个 tracks 都产生新 assistant message
  - conversation.userId 隔离

  ---
  M5：Add Model Mid-Conversation + Backfill

  目标

  用户可以在对话中途添加新模型，新模型需要回放历史用户 turns，追上上下文。

  必须实现

  1. API route

  建议：

  app/api/conversations/[id]/tracks/route.ts

  请求：

  {
    providerId: string;
    modelId: string;
    apiKeyId?: string;
    label?: string;
    backfill: true
  }

  2. Backfill 逻辑

  新模型加入 conversation 时：

  1. verify conversation belongs to user
  2. create new ConversationTrack
  3. 获取该 conversation 所有历史 ConversationTurn，按 createdAt asc
  4. 对每个 historical user turn：
    - create user TrackMessage
    - stream assistant response
    - 保存 assistant message
    - SSE 通知 backfill progress
  5. 完成后 track 可参与后续 follow-up

  3. SSE events

  建议：

  track-created
  backfill-turn-start
  backfill-delta
  backfill-turn-done
  backfill-error
  backfill-done

  所有事件必须带 trackId。

  4. Tests

  至少：

  - 新 track 回放所有历史 user turns
  - 回放结果只写入新 track
  - 不影响已有 tracks
  - 无权限访问他人 conversation 时 401/404

  ---
  M6：File Upload

  目标

  支持图片/PDF 上传，用于问题求解、代码分析、文档阅读。

  必须实现

  1. Prisma model

  model UploadedFile {
    id          String   @id @default(cuid())
    userId      String
    filename    String
    mimeType    String
    sizeBytes   Int
    storagePath String
    createdAt   DateTime @default(now())

    user User @relation(fields: [userId], references: [id], onDelete: Cascade)

    @@index([userId])
  }

  如果需要关联消息，可加 join model 或 message file references。

  2. Upload route

  建议：

  app/api/files/route.ts

  要求：

  - requireUser
  - 限制大小，例如：
    - image max 10MB
    - pdf max 25MB
  - 允许 MIME：
    - image/png
    - image/jpeg
    - image/webp
    - application/pdf
  - 不信任用户原始文件名作为真实路径
  - 使用随机文件名/cuid
  - 防路径穿越
  - 保存到 Docker volume 兼容目录，例如：

  data/uploads/

  3. File access

  - 文件只能由 owner 访问
  - route 查询必须带 userId
  - 不要把本地绝对路径暴露给前端

  4. Message builder integration

  如果 provider 支持 vision/pdf，则后续可把文件内容/引用传给模型。

  如果时间有限，至少完成：

  - 上传
  - 列表
  - 关联 user
  - UI 中可选择上传文件
  - 对不支持文件的模型给出提示

  5. Tests

  - 文件类型校验
  - 文件大小校验
  - userId 隔离
  - storagePath 不包含原始危险路径

  ---
  M7：Markdown / KaTeX / Shiki Rendering

  目标

  高质量渲染模型输出。

  必须实现

  - Markdown
  - KaTeX math
  - Shiki code highlighting
  - XSS protection
  - 流式过程中可逐步显示文本，完成后完整渲染

  安全要求

  不要直接渲染未净化 HTML。

  禁止这种未保护写法：

  <div dangerouslySetInnerHTML={{ __html: rawHtml }} />

  如果必须使用 innerHTML：

  - 使用受信任 Markdown pipeline
  - 禁用 raw HTML 或 sanitize
  - 使用 rehype-sanitize
  - 保守 schema

  建议依赖：

  react-markdown
  remark-gfm
  remark-math
  rehype-katex
  rehype-sanitize
  shiki

  确保 CSS 包含 KaTeX 样式。

  Tests

  - Markdown link/code/table 渲染
  - math 渲染
  - script 注入不会执行/不会原样危险渲染
  - code block 渲染稳定

  ---
  M8：Tavily Web Search Tool

  目标

  提供统一 web search tool，所有模型可调用。

  必须实现

  1. Env

  TAVILY_API_KEY=""

  2. Tool implementation

  建议：

  lib/tools/tavily.ts

  要求：

  - 如果缺少 TAVILY_API_KEY，工具友好降级
  - 搜索 query 必须校验
  - 返回结构化结果：
    - title
    - url
    - content/snippet
    - score if available

  3. AI SDK v4 tools integration

  在 streamText 中配置 tools。

  注意 AI SDK v4 tool events 的类型，不要使用 v5-only API。

  4. UI

  模型卡片中显示：

  - tool call started
  - search query
  - results count
  - sources
  - final answer

  5. Tests

  - 缺少 TAVILY_API_KEY 时不会 crash
  - Tavily response 被规范化
  - search query validation
  - tool result 不泄露 key

  ---
  M9：Provider Catalog 完整化

  目标

  完善供应商管理和国内模型支持。

  必须支持

  - OpenAI
  - Anthropic
  - Google Gemini
  - DeepSeek
  - Moonshot / Kimi
  - MiniMax
  - 智谱 GLM
  - 阿里通义 DashScope / Qwen
  - custom OpenAI-compatible endpoint

  每个 provider 至少包含

  id
  name
  kind
  defaultBaseUrl
  defaultModels
  supportsVision
  supportsPdf
  supportsTools
  requiresBaseUrlOverride
  region/tag

  Base URL override

  用户保存 API Key 时可以配置 baseUrlOverride。

  UI 必须有：

  - 输入 Base URL
  - 恢复默认 Base URL 按钮
  - 对 custom-openai，Base URL 必填

  Logo upload

  如果时间充足：

  - 支持用户为 custom provider 上传 logo
  - 文件走 UploadedFile 或单独 provider logo schema

  如果时间不足：

  - 至少预留字段和 UI 入口
  - 不要阻塞核心功能

  ---
  M10：UI Polish

  视觉方向

  采用 Editorial / Magazine 风格：

  - light theme 优先
  - 支持 dark theme
  - serif typography 用于标题/回答
  - UI 字体用于控件
  - code font 用于代码块
  - 避免默认模板感

  必须完善页面

  - login
  - register
  - settings
  - chat
  - compare
  - conversation detail
  - empty states
  - loading states
  - failed states
  - unauthorized states

  Accessibility

  至少保证：

  - semantic HTML
  - label/input 关联
  - keyboard 可操作
  - focus states
  - color contrast 基本合格
  - prefers-reduced-motion 支持

  Responsive

  至少测试宽度：

  - 375
  - 768
  - 1024
  - 1440

  ---
  M11：Docker / Deployment

  必须新增/完善

  Dockerfile
  docker-compose.yml
  .dockerignore
  .env.example
  README.md

  Docker 要求

  - 单 container
  - SQLite 数据 volume
  - uploads volume
  - npm build 在 image 内通过
  - 启动时确保：
    - prisma generate
    - prisma migrate deploy
    - Next.js app start

  docker-compose.yml

  至少：

  services:
    app:
      build: .
      ports:
        - "3000:3000"
      env_file:
        - .env
      volumes:
        - ./data:/app/data

  README 必须包含

  - 安装
  - env 配置
  - APP_SECRET 生成
  - 创建管理员
  - 启动 dev
  - Docker 启动
  - 添加 API Key
  - 使用多模型对比
  - 常见问题

  ---
  M12：Tests / Quality Gate

  必须运行

  最终必须执行：

  npm run test
  npm run build
  docker compose build

  如果配置了 E2E，也运行：

  npx playwright install chromium
  npx playwright test

  如果 E2E 需要真实 API Key 才能完整跑，则至少提供 mock/smoke 测试：

  - login page loads
  - register page loads
  - unauthenticated user redirects to login
  - settings requires auth
  - compare page requires auth

  不允许

  - 不允许删除测试来让 CI 通过
  - 不允许降低 coverage threshold 来掩盖问题
  - 不允许忽略 TypeScript 错误
  - 不允许使用 any 大面积绕过类型
  - 不允许泄露 API Key
  - 不允许 route 缺少用户鉴权

  ---
  7. 安全要求

  必须严格遵守。

  7.1 API Key

  禁止：

  - API response 返回 decrypted API key
  - list API keys 返回 encryptedKey
  - 前端保存明文 API key
  - console.log API key

  允许：

  - 创建/更新时接收明文，然后立即加密保存
  - provider resolver 内部短暂解密使用

  7.2 用户资源隔离

  所有用户资源查询必须带 userId 或通过 owner relation 限制：

  - ApiKey
  - Conversation
  - ConversationTrack
  - TrackMessage
  - UploadedFile
  - custom provider/logo if implemented

  错误示例：

  await db.apiKey.findUnique({ where: { id } });

  正确示例：

  await db.apiKey.findFirst({
    where: {
      id,
      userId,
    },
  });

  7.3 文件上传

  必须防止：

  - 路径穿越
  - 任意文件类型
  - 超大文件
  - 文件归属绕过
  - 暴露服务器绝对路径

  7.4 Markdown XSS

  必须防止：

  - script 注入
  - raw HTML 注入
  - dangerous links

  7.5 自定义 endpoint SSRF 风险

  因为用户可以配置 OpenAI-compatible Base URL，有 SSRF 风险。

  私人部署可接受较宽松策略，但至少：

  - 校验必须是 http/https URL
  - 生产建议只允许 https
  - 禁止明显危险协议：
    - file:
    - ftp:
    - gopher:
    - javascript:
  - UI 提示：只添加可信 endpoint

  如果实现更严格限制，可考虑阻止 localhost/private
  IP。但自托管用户可能需要本地模型，所以不要无脑禁止本地地址，除非提供配置开关。

  7.6 Session Cookie

  必须：

  httpOnly: true
  sameSite: "lax"
  secure: process.env.NODE_ENV === "production"

  ---
  8. SSE 实现要求

  这是项目核心，必须稳健。

  8.1 后端 SSE

  必须：

  - event 格式统一
  - data JSON.stringify
  - 每个 model event 都带 trackId
  - 一个 track 失败发送 track-error
  - 其他 track 继续
  - 所有 track 完成后发送 all-done
  - controller close 后不要 enqueue
  - 使用 TextEncoder

  建议 helper：

  const createSseEvent = (event: string, data: unknown) =>
    encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  8.2 前端 SSE parser

  必须处理 chunk 边界。

  错误：

  const events = chunk.split("\n\n");

  正确方向：

  let buffer = "";

  buffer += decoder.decode(value, { stream: true });
  const parts = buffer.split("\n\n");
  buffer = parts.pop() ?? "";

  for (const part of parts) {
    parseEvent(part);
  }

  8.3 错误隔离

  不要这样：

  await Promise.all(trackStreams);

  因为一个失败会 reject 全部。

  使用：

  await Promise.allSettled(trackStreams);

  或每个 track 内部 catch 后发送 track-error。

  ---
  9. Git 工作流

  请按 milestone 或逻辑块提交 commit。

  Commit message 使用 conventional commits：

  feat: add auth and encrypted api key management
  feat: add single model streaming chat
  feat: add multi-model compare streaming
  feat: add shared context and backfill
  feat: add file upload and rich rendering
  feat: add tavily search tools
  feat: add docker deployment
  test: add integration and e2e coverage
  fix: resolve build and type errors

  最终至少一次 commit。

  提交前执行：

  git status
  git diff --stat
  npm run test
  npm run build
  docker compose build

  ---
  10. 推荐执行策略

  虽然目标是完成 M1-M12，但不要一次性无序修改。

  请按以下阶段推进：

  Phase 1：盘点和修复基础

  - 读取项目状态
  - 确认依赖
  - 确认 Prisma schema
  - 确认 M1/M2 是否已落地
  - 修复当前 build/test 的基础问题

  Phase 2：M1-M2 补齐

  - Auth
  - API Key
  - Provider resolver
  - Single chat

  运行：

  npm run test
  npm run build

  Phase 3：M3-M5 核心对比

  - Multi-model compare
  - Shared-context multi-turn
  - Add model with backfill

  重点测试 SSE 和数据库一致性。

  Phase 4：M6-M8 增强能力

  - File upload
  - Markdown/KaTeX/Shiki
  - Tavily search

  重点测试安全边界。

  Phase 5：M9-M11 产品化

  - Provider catalog
  - UI polish
  - Docker
  - README

  Phase 6：M12 质量门禁

  - Unit tests
  - Integration tests
  - E2E smoke
  - Build
  - Docker build
  - Security review
  - Commit

  ---
  11. 最终必须汇报

  完成后，请按以下格式汇报：

  # 完成汇报

  ## 已完成

  - ...

  ## 测试结果

  - unit:
  - integration:
  - e2e:
  - build:
  - docker:
  - coverage:

  ## 主要文件变更

  - ...

  ## 数据库迁移

  - ...

  ## 启动方式

  ```bash
  npm install
  npx prisma migrate dev
  npm run dev

  Docker 启动

  docker compose up -d

  初始化管理员

  npm run create-admin -- --username admin --password "your-password"

  使用流程

  1. 登录管理员
  2. 创建邀请码
  3. 用户注册
  4. 到 settings 添加 API Key
  5. 到 compare 选择多个模型
  6. 输入问题并查看并发回答

  已知限制

  - ...

  安全检查结果

  - API key leakage:
  - userId isolation:
  - file upload:
  - markdown XSS:
  - custom endpoint SSRF:
  - session cookie:

  后续建议

  - ...

  ---

  ## 12. 如果遇到问题

  ### 12.1 AI SDK 类型错误

  优先确认版本：

  ```bash
  npm ls ai @ai-sdk/openai @ai-sdk/anthropic @ai-sdk/google @ai-sdk/deepseek

  必须保持 v4 方案。

  12.2 Prisma SQLite 路径错误

  确认 .env：

  DATABASE_URL="file:../data/data.db"

  不要改成 file:./data/data.db，否则可能创建到 prisma/data/data.db。

  12.3 Vitest 误加载 Playwright

  vitest.config.ts 应排除：

  exclude: ["tests/e2e/**"]

  12.4 Playwright Windows 安装

  Windows 不要使用 Linux-only 的：

  playwright install --with-deps

  使用：

  npx playwright install chromium

  12.5 Next route handler 测试 cookies 报错

  可以 mock session-cookie helper，或者用 E2E 测试 cookie 行为。

  12.6 Docker SQLite volume 问题

  确保：

  - /app/data 存在
  - compose 挂载 ./data:/app/data
  - DATABASE_URL 在容器内仍能正确指向 Prisma schema 相对路径或使用合适路径

  ---
  13. 不要做的事情

  不要：

  - 不读项目现状就大规模覆盖文件
  - 升级到 AI SDK v5
  - 升级到 Prisma v7
  - 升级到 Zod v4
  - 删除测试
  - 降低 coverage threshold
  - 暴露 API Key
  - 忽略 userId 隔离
  - 用未净化 HTML 渲染 Markdown
  - 让一个模型 stream 失败导致所有模型失败
  - 只实现 happy path
  - 只输出建议不修改文件
  - 跳过 build
  - 跳过 Docker build
  - 提交前不看 git diff

  ---
  14. 成功标准

  项目最终成功标准：

  1. 可以 Docker 启动
  2. 可以创建管理员
  3. 可以邀请码注册用户
  4. 用户可以保存自己的 API Key
  5. API Key 加密存储，不泄露
  6. 用户可以单模型聊天
  7. 用户可以选择多个模型并发对比
  8. 每个模型独立流式输出
  9. 一个模型失败不影响其他模型
  10. 支持多轮共享上下文
  11. 支持中途添加模型并回放历史
  12. 支持文件上传基础能力
  13. Markdown/数学/代码渲染安全可用
  14. Tavily search 缺 key 时不崩，有 key 时可用
  15. 国内 provider / custom endpoint 可配置
  16. 测试通过
  17. build 通过
  18. Docker build 通过
  19. Git commit 完成

  请严格以这些标准为准完成实现。

  ---