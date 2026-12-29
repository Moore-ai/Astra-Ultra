# Astra Frontend（Vue 3 + TypeScript + Vite）

M0 提供登录表单、角色导航、账号菜单、会话列表与最近一条消息的摘要。工作台、通讯录和管理页暂为路由占位。消息历史、发送、SSE 和 AI 助手尚未接入。

## 本地联调

1. 推荐 Node 24.15+。在 `frontend/` 执行 `npm ci`、`npm run verify`，再以 `npm run dev` 启动。Vite 将 `/api` 代理到 `localhost:8080`。
2. 业务账号从 `/login` 登录后默认进入 `/work`，选择「查看消息」。也可直接打开 `/messages?cid=4`，登录后回到有权访问的地址。管理员进入 `/admin/users`。页面守卫只控制展示，数据权限由服务端校验。
3. [正式契约](../docs/openapi.yaml)中的 `login`、`getCurrentUser`、`logout` 和 `listConversations` 需由 core 提供。所有请求由 `src/api/client.ts` 发出。后端未启动时登录会提示失败，测试替身仅用于测试。
4. 当前标签页用 `sessionStorage` 保存 JWT，刷新时通过 `/api/auth/me` 恢复身份。退出清除本地凭据并请求服务端记录退出。列表每页请求 20 项，页码与选中会话保存在 URL 中。可按数字主键或当前页已有的会话编号定位，摘要来自 `lastMessage`。

## 目录约定

```
src/
├─ api/        按模块封装 REST 调用（auth/chat/directory/workbench/agent/admin）
├─ sse/        fetch-event-source 封装（Agent Run SSE / Chat SSE）
├─ stores/     Pinia stores
├─ router/     Vue Router 与角色导航守卫（仅展示层）
├─ components/ 设计系统与业务通用组件
├─ features/   按功能域组织页面与交互（auth/shell/workbench/messages/directory/agent/admin）
├─ styles/     设计 token CSS Variables 与基础样式
├─ utils/      时间/Markdown 安全渲染/contextRef 等工具
└─ views/      路由页面
```

## 说明

- 依赖清单依据 `docs/technical-design.md` §1：Vue 3、Vue Router、Pinia、Element Plus（按需引入）、Axios、@microsoft/fetch-event-source、markdown-it、DOMPurify、dayjs；测试使用 Vitest。
- `src/styles/tokens.css` 映射 [设计令牌](../docs/design-tokens.json)和 Element Plus 主题，通用控件样式位于 `src/styles/base.css`。令牌获批变更后，运行 `node scripts/tokens.mjs` 更新 CSS。用 `node scripts/tokens.mjs --check` 只读检查文件是否同步。
- `npm run verify` 串行检查 OpenAPI、生成类型、ESLint、Vitest 和包含 vue-tsc 的构建。契约调整后运行 `npm run api:generate` 并提交生成文件。用 `import type { operations, components } from './generated'` 在 src/api 内引用。
- 构建后执行 `npx playwright install chromium` 和 `npm run test:e2e`，默认启动 Vite preview。设置 `ASTRA_E2E_URL` 时直接测试部署入口及反向代理，见[完整命令](../README.md)。跨组约定见 [并行开发指南](../docs/parallel-development.md)。
