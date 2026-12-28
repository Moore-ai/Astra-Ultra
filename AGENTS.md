# AGENTS.md — Astra 项目总入口

> 本文件是仓库唯一总入口；旧版“原型维护说明”已废弃。所有接手的 agent / 开发者先读本文件，再按 §3 顺序读 `docs/`。

## 1. 项目定位

Astra 是一个「事件协同办公」全栈基础版项目（自建聊天 + 工作台事件协作 + 单 Agent 助手 + 系统管理）。

当前仓库处于**规划与设计阶段**：

- 步骤 1（需求规格）、步骤 2（领域模型与模块边界）、步骤 3（UI/UX 设计）已完成，产物在 `docs/`；
- 正式工程代码尚未创建；后续后端与前端将分别落在 `backend/`（Maven 多模块）与 `frontend/`（Vue 3 + TS + Vite）；
- 根目录的 `prototype/` 是**已冻结的旧原型**，只作参考，不参与构建、不再迭代。

## 2. 仓库结构

```
D:\edge\design\
├─ AGENTS.md                 # 本文件：唯一总入口
├─ docs\
│  ├─ requirements.md        # 步骤1：需求规格说明书 v0.1（P0/P1 范围、FR/BR/UC、验收）
│  ├─ prototype-inventory.md # 原型全部功能/规则分类清单（需求/设计/剔除/不纳入/P1）
│  ├─ domain-model.md        # 步骤2：领域模型、状态机、模块边界、Tool 与审计
│  ├─ ui-design.md           # 步骤3：Figma-ready UI/UX 设计规范（页面/组件/流程/交接）
│  ├─ design-tokens.json     # 步骤3：结构化设计 token
│  ├─ database-design.md     # 步骤4：数据库设计（表/索引/约束/样例数据口径）
│  ├─ technical-design.md    # 步骤6：技术方案（架构/安全/SSE/部署/测试）
│  ├─ openapi.yaml           # 步骤5：OpenAPI 3.0 接口契约（40 个操作）
│  └─ api-design.md          # 步骤5：契约说明（错误码/SSE 事件/权限口径/需求追踪）
├─ database\                 # 步骤4：MySQL DDL 与样例数据
│  ├─ 01_schema.sql          # 建库建表（MySQL 8.0.16+，24 张表）
│  ├─ 02_seed_sample.sql     # 样例数据（聊天/事件/问题/任务/Skill 等）
│  └─ README.md              # 导入说明
├─ backend\                  # 后端 Maven 多模块骨架（Spring Boot 3，已可 mvn package）
│  ├─ astra-common / astra-core / astra-workbench / astra-agent / astra-app
│  └─ README.md              # 模块职责、依赖规则、启动说明（业务实现待 M1~M4）
├─ frontend\                 # 前端 Vue 3 + TS + Vite 骨架（已可 npm run build）
│  ├─ src/                   # api/sse/stores/router/components/features/styles/utils/views
│  └─ README.md
└─ prototype\                # 冻结原型（只读参考，vanilla JS，可 file:// 离线打开）
   ├─ fusion.html / 融合版.html
   ├─ fusion-*.js / fusion-*.css
   ├─ assistant.css / assistant.svg
   ├─ chat-data.js           # 种子数据（20 人/16 会话/86 成员/10000 消息）
   └─ A\events.js            # 教学事件目录/问题/任务样例数据
```

## 3. 阅读顺序与权威性

1. `docs/requirements.md`：范围、角色、功能需求（`FR-*`）、业务规则（`BR-*`）、验收场景（`UC-*`）。
2. `docs/domain-model.md`：限界上下文、实体/状态机、模块依赖方向、Tool 与审批、候选表清单。
3. `docs/ui-design.md` + `docs/design-tokens.json`：P0 页面规格、组件规范、Figma 画板/流程、文案；原型未列的细节以设计文档为准。
4. `docs/prototype-inventory.md`：需要对照旧原型功能时查阅，确认该功能是“需求 / 设计参考 / 剔除 / 不纳入 / P1”。
5. `docs/technical-design.md` + `docs/openapi.yaml` + `docs/api-design.md`：技术实现约定、OpenAPI 契约、错误码与 SSE 事件口径。
6. `docs/database-design.md` + `database/`：表结构、索引/约束与样例数据导入说明。

规则：

- 文档之间若出现冲突，**先停下并更新文档**，不要在代码里私自选择；修改需求/模型/UI 设计时必须同步更新对应文档。
- 文档中提到的 `fusion.css`、`fusion-work.js`、`fusion.html` 等原型文件均位于 `prototype/` 下。
- 文档尚未覆盖的新决策，先补充/修订文档并记录原因，再实现。

## 4. `prototype/` 冻结规则（重要）

`prototype/` 是**只读冻结参考**，用于观看视觉/文案/交互和验收对照，不是正式工程代码：

1. **禁止**修改、重命名、移动、删除、新增 `prototype/` 下任何文件（包括 HTML/CSS/JS、`chat-data.js`、`A/events.js`）。
2. **禁止**让正式工程依赖、引用或打包 `prototype/` 里的文件；`prototype/` 不参与构建、测试、部署。
3. 禁止直接复制原型 JS 的业务逻辑/规则引擎/本地存储实现到正式代码；需要实现时按 `docs/requirements.md` 与 `docs/domain-model.md` 重新在后端领域模型内实现。
4. 原型仅通过 `file://` 离线查看：`prototype/fusion.html`（规范入口）或 `prototype/融合版.html`（等价别名，两者资源列表一致）。
5. `prototype/chat-data.js` 与 `prototype/A/events.js` 的数据内容后续仅作为**测试样例数据来源**（步骤 4 之后转成 SQL 测试样例）；数表结构、字段口径以 `docs/domain-model.md` 和后续数据库设计为准。
6. 不要“回改原型”来体现新需求；新需求（如 Agent 弹窗、`@this`、简化权限、去掉我的工单等）只落在正式工程和 `docs/` 中。

**明确已剔除、不要从原型带回的功能**（完整清单见 `docs/prototype-inventory.md`）：

- 独立 AI 页面、按场景独立设计的 AI 助手、旧本地规则问答/摘要/工单抽取引擎；
- 工作台：截止时点回放/自定义时段范围、我的工单及工单草稿、并发事项演示、内嵌/侧栏助手、本地新增问题提示；
- 回复：会商群/自动建群/“会商回原群”、正式答复开关、主管查看下属私聊、跨部门查阅申请与时间窗授权；
- 消息：自动登记问题、模拟发送异常/模拟事件、已读/送达模拟、附件、撤回；
- 系统管理：数据导入向导、超时与提醒、运行监控页、失败注入、旧检索参数（topK/向量权重等）、全局系统 Prompt 配置页；
- 演示机制：身份切换、`localStorage` 持久化、模拟状态/分支/授权覆盖。

> 已纳入 P1、P0 不做：工作回顾、数据看板、Agent 个人记忆与偏好、个人 Skill（创建/分享/审核）。

## 5. 已确认的技术与产品决策

| 项 | 决策 |
|---|---|
| 后端 | Spring Boot 3 + Maven 多模块模块化单体：`astra-common` / `astra-core` / `astra-workbench` / `astra-agent` / `astra-app` |
| 模块依赖 | `app → agent/workbench/core`；`agent → workbench/core`；`workbench → core`；`core → common`；禁止反向/循环；模块间只走公开接口/DTO，禁止跨模块访问 Mapper/表 |
| 前端 | Vue 3 + TypeScript + Vite（`astra-web`），只通过 REST/SSE 交互，不承载权限/业务规则 |
| 数据与部署 | MySQL 8 + Redis + Docker Compose；表按模块前缀归属（`iam_* / chat_* / audit_* / wb_* / agent_*`） |
| AI 形态 | 单一通用 Agent + 全局弹窗；场景能力是 Tool；Harness 负责会话/运行/规划/Tool 调度/审批/超时/执行过程；OpenAI 兼容协议（`base_url/model/api_key` 服务端保存脱敏）；回答 SSE 流式 |
| P0 Tool | `analyze_event`、`summarize_conversation`、`draft_reply`（只读自动执行）；`create_question`、`create_task`（写入，用户本人弹窗确认后执行） |
| Agent 入口 | 全局按钮打开弹窗；工作台详情 Agent 按钮自动填 `@this`；消息页仅保留「AI 总结」入口（打开同一弹窗）；无独立 AI 页面；单条消息解读/近 N 天总结仅作为同一摘要 Tool 的可选参数，P0 不设单独入口 |
| 权限 | 四角色（一线/运维/业务管理/系统管理员）；业务数据按会话成员关系读写；管理员不读消息正文、不代发、不进入业务会话/工作台；无多租户/身份切换/模拟授权 |
| 范围 | P0：登录/JWT、消息聊天、通讯录、工作台、Agent 弹窗与 Tool、系统管理（用户与权限 / Skill 管理 / 模型配置 / 审计日志）；P1：工作回顾、数据看板、Agent 个人记忆偏好与个人 Skill |
| 关键简化规则 | 回复问题即置为「已回复·待确认」（无正式答复开关）；后端消息发送幂等防重复；不自动建会商群；模型配置不含旧检索参数与全局 Prompt 页；Skill 提示词由各 Skill 模板维护；P0 问题状态以创建/指派/答复流转为主，其余状态保留样例兼容 |

## 6. 当前进度与下一步

| 步骤 | 内容 | 状态 |
|---|---|---|
| 1 | 需求规格说明书 | 已完成（`docs/requirements.md` v0.1，已按确认结果更新） |
| 2 | 领域模型与模块边界 | 已完成（`docs/domain-model.md` v0.1，待评审） |
| 3 | 原型评审与 UI/UX 设计（Figma-ready） | 已完成（`docs/ui-design.md`、`docs/design-tokens.json`） |
| 4 | 数据库设计（按 `domain-model.md` §7 实体与模块归属；含样例数据 SQL） | 已完成（`docs/database-design.md`、`database/01_schema.sql`、`database/02_seed_sample.sql`） |
| 5 | API 接口契约（OpenAPI，先契约后并行开发） | 已完成（`docs/openapi.yaml` v0.1、`docs/api-design.md` v0.1，待评审） |
| 6 | 技术方案（部署/安全/SSE/实时通道/测试策略） | 已完成（`docs/technical-design.md` v0.1，待评审） |
| 7 | 约束文档与验收门禁（开发前定稿） | 待做 |

待评审事项见 `docs/domain-model.md` §8（D-01～D-10）与 `docs/ui-design.md` §9（A-01～A-10）；未确认前按文档中的默认假设执行，确认后先更新文档。

## 7. 后续开发约定（开始写代码后生效）

- 开工前先完成步骤 4～7 文档；按模块并行开发，接口以 OpenAPI 合约为准，前端可用 mock 先行。
- 后端必须用 ArchUnit / Spring Modulith 测试固化 §5 的模块依赖与表归属规则；不得在 `astra-agent` 或 `astra-workbench` 中直接访问其他模块 Mapper/表。
- Agent Tool 必须调用领域服务并携带服务端解析的当前用户上下文；禁止信任前端传入的权限/用户标识；写入 Tool 必须走审批挂起/确认流程并记审计。
- 前端使用 `docs/design-tokens.json` 与 `docs/ui-design.md` 的组件/页面规范；不要引入未在技术方案中批准的框架/依赖；禁止复制 `prototype/` 里的 HTML/JS 代码。
- 所有新功能/改动需能追踪到 `requirements.md` 的需求编号；修改行为时同步更新需求/领域/UI 文档。
- 当前没有构建、lint、测试脚本；待步骤 4～7 完成后在 `backend/` 与 `frontend/` 内建立并登记对应验证命令（单元、契约、E2E、视觉回归）。
