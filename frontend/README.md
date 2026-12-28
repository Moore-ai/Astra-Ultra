# Astra Frontend（Vue 3 + TypeScript + Vite 骨架）

当前仅搭建工程骨架，页面与业务代码按 `docs/ui-design.md`、`docs/openapi.yaml`、`docs/technical-design.md` 在 M1~M4 实现。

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
- `src/styles/tokens.css` 仅为占位，实现时以 `docs/design-tokens.json` 为准。
- 当前未包含 ESLint/Playwright 配置，将在 M0 工程化阶段按步骤 7 约束文档补齐。
- 安装与启动（需 Node 20+）：

```powershell
cd frontend
npm install
npm run dev      # http://localhost:5173，/api 代理到 http://localhost:8080
npm run build
```
