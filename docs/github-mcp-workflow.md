# Astra GitHub MCP 与分支协作工作流 v1.0

| 项目 | 内容 |
|---|---|
| 版本 | v1.0 |
| 日期 | 2026-12-28 |
| 适用范围 | 所有通过 GitHub MCP 或本地 Git 参与 Astra 仓库协作的 agent / 开发者 |
| 仓库 | `zxyzsszws/Astra-Ultra`，默认分支 `main` |
| 关联文档 | `AGENTS.md`、`docs/development-constraints.md`、`docs/acceptance-gates.md` |

> 本文件定义「谁可以做什么、怎么通过 GitHub MCP 协作」。技术/编码/测试/验收门禁仍以 `docs/development-constraints.md` 与 `docs/acceptance-gates.md` 为准；两者冲突时先停下更新文档并询问用户。

---

## 1. 核心原则

1. **`main` 是唯一集成分支，只能通过 PR 合入**；功能模块 agent 不直接修改 `main`，也不修改其他模块的代码。
2. **验收/合并负责人（Maintainer）管理 `main`**：主动处理提交（PR）、评审、合并、关闭/驳回不适合的 PR，评估变更请求，维护 main 的健康与门禁。
3. **越界或新需求通过 Issue 提出变更请求，不先写代码**：功能模块发现必须新增/修改的需求或需要动其他模块时，通过 GitHub MCP 在仓库创建变更请求 Issue；由验收负责人评估：不必要则说明理由并关闭，必要则纳入下一轮迭代（或紧急处理），更新需求/设计/契约后再安排实现。
4. **没有配置 MCP 或鉴权失败时先问用户**：agent 需要操作 GitHub 但当前无 MCP/无权限/401/403 时，先向用户说明需要的配置与最小权限，由用户配置或提供安全的凭据；**禁止把 API Key 写入仓库、文档、Issue/PR、日志或 git remote URL**。
5. **工具不能替代流程与门禁**：MCP 可以建分支、写文件、建 PR/Issue、合并 PR，但必须先满足本文件角色规则和 `docs/acceptance-gates.md` 门禁；不要用 MCP 绕过评审/测试/权限。

---

## 2. MCP 配置与 API Key 规则

### 2.1 配置方式（需用户完成）

- MCP Server 地址：`https://api.githubcopilot.com/mcp/`（由用户在 agent/OpenCode 配置中设置，代表本 agent 的 GitHub 身份）。
- 凭据：用户自己的 GitHub **Fine-grained Personal Access Token**，只授权本仓库 `zxyzsszws/Astra-Ultra`。
- **agent 需要 GitHub 操作但当前会话没有 MCP/工具不可用/鉴权失败时**：
  1. 明确告诉用户失败的操作、现象（如 401/403、无 github 工具）；
  2. 请用户在其 MCP 配置中为当前 agent 配置 GitHub MCP 与 token（不要把 token 贴到仓库/PR/Issue/聊天记录里）；
  3. 用户配置完成后再重试；未配置前不得改用其他绕过方式写入仓库（只读分析可以继续）。

### 2.2 最小权限建议

| 角色 | 需要权限 | 说明 |
|---|---|---|
| 功能模块 agent（core/workbench/agent/frontend） | Contents: Read and write；Pull requests: Read and write；Issues: Read and write；（建议）Actions: Read | 只能在自己的分支写代码、开/更新 PR、提变更请求 Issue、看 CI 结果 |
| 验收/合并负责人（Maintainer） | Contents: Read and write；Pull requests: Read and write（含评审/合并）；Issues: Read and write；Actions: Read and write | 评审/合并 PR、关闭/驳回 PR、评估并关闭 Issue、管理标签/里程碑、查看/触发/重跑工作流、处理 main 合并冲突 |
| 只读分析/文档助手 | Contents: Read（写文档则需 Read/write）；Issues: Read and write；Pull requests: Read | 按实际任务最小化授权 |

- 当前用户提供的 PAT 权限为 Contents / Pull requests / Issues / Actions 的 Read and write（已覆盖上述开发/验收操作；**不包含仓库 Administration 权限**，因此分支保护规则需要仓库所有者/用户手动在 GitHub Settings 配置）。
- **禁止**把 token 写入 `.env` 提交、`AGENTS.md`、`docs/`、Issue/PR 正文、提交信息或命令输出；不要在对话中复述完整 token。
- 本地 `git` 若配置 GitHub remote，不要把 token 写进 URL；用凭据管理器或 SSH。本仓库已有 `github` remote 指向 `Astra-Ultra`；另有 `origin`（非 GitHub 镜像），除非用户明确指定，不要推到 `origin`。

### 2.3 接入自检（agent 执行写操作前）

若 Github MCP 工具可用，建议先做以下只读/低风险检查：

1. `get_me`：确认登录身份正确（例如 `zxyzsszws`）。
2. `list_branches` / `list_commits` / `get_file_contents`：确认能读到 `Astra-Ultra` 的 `main` 与当前最新提交。
3. 需要验证写权限时：使用临时分支（如 `chore/mcp-verify-YYYYMMDD`）做小文件 + 草稿 PR，验证后关闭 PR/清理分支；不要用 `main` 做写权限测试，也不要把临时文件合并到 main。
4. Actions：若当前 MCP 工具集未暴露 Actions 工具或仓库尚无 workflow，需明确告知用户「Actions 权限暂无法通过当前 MCP 验证」，可后续在配置好 Actions 工具或存在 workflow 后用 CI 日志/触发结果验证；不要伪造 CI 结果。

### 2.4 分支保护建议（用户/仓库所有者操作）

- 在 GitHub 仓库 Settings/Rules 中保护 `main`：禁止直接 push/force push；要求 PR 合并；要求至少 1 个 approve（公共/跨模块 2 个）；要求状态检查（CI）通过后再合并；限制可合并角色。
- 当前 PAT 无 Administration 权限，验收负责人/用户需要提醒仓库所有者完成该配置；在配置前，验收负责人靠流程把关，不接受直接推 main 的变更。

---

## 3. 角色与职责

| 角色 | 可以做 | 不可以做 |
|---|---|---|
| **用户（Owner）** | 配置 MCP/API Key；决定需求与优先级；最终裁决争议；管理仓库权限/分支保护；授权例外 | — |
| **验收/合并负责人（Maintainer / acceptance）** | 主动检查 open PR/Issue；评审代码与证据；运行/核对 CI 与门禁；合并/关闭 PR；解决合并冲突（必要时与作者协作）；评估变更请求并关闭/排期；管理 main、标签/里程碑、发布与分支清理 | 不经评审直接写入功能代码到 main；忽略门禁/测试强推；替功能模块实现越界大功能（如确需紧急修复应走 PR 并记录） |
| **功能模块 agent**（core/workbench/agent/frontend/docs） | 在负责模块内按需求开发；建自己的功能分支；提交 PR 到 main；提变更请求 Issue；响应评审意见；补测试/文档 | 直接改 main；改其他模块/原型文件；未确认模块就开始开发；未获批准就实现越界/新需求；合并自己的 PR；把密钥写入仓库 |
| **CI / Actions** | 自动构建、测试、检查；作为合并证据 | 被绕过或被伪造结果 |

> 角色确认仍遵守 `AGENTS.md` §0：不清楚自己负责哪个模块时禁止先开发，先向用户询问。

---

## 4. 标准协作流程

### 4.1 功能模块提交变更（正常流程）

1. **确认角色/模块与范围**（AGENTS §0）：只处理自己负责模块内的已批准任务/需求编号。
2. 同步 `main` 最新（本地 `git fetch`/`pull` 或 `get_file_contents` 核对基线），新建分支：`feat/<module>-<简述>` / `fix/<module>-<简述>` / `docs/<简述>`。
3. 修改范围仅限负责模块 + 必要文档；遵守 `development-constraints.md`；同步更新契约/迁移/设计文档。
4. 本地/CI 运行门禁检查（后端 `mvn -B verify`、前端 `lint/typecheck/test:unit/build`、相关 E2E/契约等），记录真实结果。
5. 通过本地 git push 分支到 `github` remote，或通过 GitHub MCP 写文件/建分支；创建 PR 到 `main`：
   - 先检查仓库是否有 PR 模板（`.github/PULL_REQUEST_TEMPLATE.md`，本仓库已提供）；
   - 标题清晰，正文按模板填写：摘要、关联 `FR/BR/UC`、变更内容/模块、测试与证据、文档/契约/迁移、风险/回滚、截图（前端）；
   - WIP 可先建 Draft PR；完成后标记 ready 并通知验收负责人。
6. 响应评审：修改/补测试/更新文档；不自行合并；PR 合并由验收负责人执行。
7. 验收负责人合并后，功能分支可清理；功能模块同步 main 再开始下一个任务。

### 4.2 越界/新需求变更请求（Change Request，必须遵守）

任何功能模块遇到以下情况，**不要直接改代码/先斩后奏**，先按本流程提请求：

- 需要修改其他模块或公共模块（`astra-common`/`astra-app`）的代码/接口/表；
- 发现当前需求之外的新功能、需求缺口或交互变更；
- 需要变更 `docs/openapi.yaml`、数据库表/迁移、设计 token/页面规范且超出本次任务范围；
- 现有验收/约束导致任务无法完成，需要例外。

流程：

1. 功能模块 agent 先**只读检索**是否已有相同/相似 open Issue（`list_issues`/`search_issues`），避免重复。
2. 通过 GitHub MCP `issue_write(method=create)` 创建 Issue（或由用户手动创建），标题以 `[CR]` 开头、加标签 `change-request`（如仓库尚未创建标签，标题前缀仍需保留并告知验收负责人/用户）：
   - 内容按 `.github/ISSUE_TEMPLATE/change_request.md` 模板；
   - 只描述问题、必要性、影响与建议，不附带未经批准的越界代码；不发 PR。
3. 验收/合并负责人收到/主动检查到 `[CR]` Issue 后评估（见 §4.4）：
   - **不必要/不成立**：评论说明理由 → 关闭 Issue（`state_reason=not_planned`）；不进入迭代。
   - **必要但下一轮**：保留 open，标记 `next-iteration`/里程碑，纳入迭代计划；通知相关模块 owner；功能模块在未获排期前不得实现。
   - **必要且紧急/当前迭代**：先更新需求/领域/接口/数据库/UI 设计文档与契约（评审通过），再拆任务给对应模块/分支；之后按正常 PR 流程实现；PR 描述引用该 Issue（`Closes #N` 或 `Refs #N`）。
   - **重复/信息不足**：补充或作为重复关闭，并说明关联 Issue。
4. 功能模块在获得接受排期并完成文档/契约更新前，不得开始实现该变更；不得通过直接发 PR 绕过变更请求流程。

### 4.3 验收/合并负责人的主动回合（每次被调用/每轮开始时）

验收/合并负责人不是被动等通知，在有 GitHub MCP/工具时应主动执行：

1. **盘点**：获取 open PR 列表、open/closed Issue、分支与（如工具可用）workflow/check 状态；确认是否有新提交、冲突、失败。
2. **评审每个 PR**：
   - 角色/模块归属是否正确（是否只改自己模块；是否碰了 `prototype/` 或 README/密钥）；
   - 范围是否符合需求/变更请求与当前迭代；关联 `FR/BR/UC`、Issue 是否齐全；
   - 是否遵守 `docs/development-constraints.md`（模块依赖、无跨模块 Mapper、无未批准依赖、API 契约/迁移/设计文档是否同步）；
   - 测试/门禁证据是否真实、足够（必要时查看 code/PR 文件或让作者补；不要只看描述）；
   - 安全/权限/密钥/审计/数据迁移检查；
   - 代码质量与可维护性；给出 approve / request changes / comment。
3. **合并或关闭**：
   - 通过评审且门禁齐全 → 合并到 `main`（默认 `squash`；提交信息清晰，如 `merge: <PR title> (#N)`），确认提交成功；
   - 不通过 → 评论原因、request changes 或关闭 PR（不必要/越界/重复），不要直接修改作者分支（除非与作者/用户确认）；
   - 合并冲突：先判断是否跨模块/大范围；能协调的让作者 rebase/解决，确需验收处理时在保留作者意图前提下小范围解决并记录。
4. **处理后状态**：
   - 重新检查 `main` 是否仍包含正确提交/文件（可用 `list_commits`/`get_file_contents`）；
   - 处理/评估 open 变更请求（按 §4.2/§4.4）；
   - 必要时清理已合并分支；
   - 输出本轮处理摘要（处理了哪些 PR/Issue、合并/关闭/待办、未解决的阻塞项与原因）给用户。
5. **模板/门禁维护**：验收角色维护 PR/Issue 模板、标签/里程碑、门禁记录；任何规则变更先更新文档并通过用户/团队评审。

### 4.4 变更请求评估标准（验收负责人）

| 维度 | 问题 |
|---|---|
| 必要性 | 是否阻塞当前任务/P0 主流程？是否有替代方案？不做会怎样？ |
| 范围/归属 | 属于哪个模块？是否违反模块边界/已确认需求/排除项（如会商群/我的工单/独立 AI 页等）？ |
| 需求追踪 | 对应新 `FR/BR` 还是现有需求遗漏？需要更新 `requirements.md` 吗？ |
| 影响面 | 是否影响 OpenAPI、数据库迁移、UI 设计/token、权限/安全/审计、跨模块接口？ |
| 成本/风险/时机 | 开发/测试/迁移成本、风险、是否适合当前迭代；P0 必须先修还是可 P1/下一轮 |
| 决策 | 驳回（comment + close not_planned）/ 接受当前迭代 / 纳入下一轮迭代 / 需要用户裁决 |

- 属于**明确排除项**或与已确认需求冲突的请求默认驳回，除非用户明确批准并更新需求文档。
- 紧急安全/阻塞问题（如密钥泄露、主流程不可用）验收负责人应立即告知用户并优先处理，但仍需在 Issue/PR 记录原因与后续补齐测试/文档。

---

## 5. GitHub MCP 操作规则（硬性）

1. **先读后写**：写操作前先读目标分支/文件/PR/Issue 当前状态与 SHA；避免覆盖他人更新；更新已有文件需带当前 `sha`。
2. **分支隔离**：所有代码/文档修改先在自己的分支；禁止直接往 `main` 写文件/提交（验收合并通过 PR 完成）。
3. **禁止破坏性操作**：除非用户明确指示，不得删除仓库、强制推送、删除他人分支、关闭他人 Issue/PR（验收角色处理变更请求/异常 PR 除外）、修改仓库设置。删除/关闭必须给出原因。
4. **PR 规范**：先查 `.github/PULL_REQUEST_TEMPLATE.md` 并按其结构填写；WIP 用 Draft；不把无关修改混进同一 PR；前端修改附关键页面截图/录屏；接口/迁移变更附契约/迁移与测试结果。
5. **Issue 规范**：创建前先搜索避免重复；变更请求必须用 `[CR]` + `change-request` 标签/模板；关闭 Issue 必须带 `state_reason`（已完成/不予计划/重复）并评论原因。
6. **评审规范**：不能 approve/merge 自己的 PR；验收评审按 `docs/acceptance-gates.md` 与 PR 清单逐项检查；需要修改时用 request changes/评论说明具体问题；合并前确认最新 `main` 通过/无冲突。
7. **Actions/CI**：不得伪造或绕过 CI；若 MCP 未提供 Actions 工具，可请用户/验收使用 GitHub 页面/`gh`/REST（注意密钥安全）核对；工作流失败要修复或说明原因后才能合并（S0/S1 阻断）。
8. **密钥安全**：任何 MCP 调用参数/输出、Issue、PR、评论、提交中不得包含 token、密码、真实 API Key、完整业务消息正文或私有推理；发现泄露立即停止并通知用户轮换。
9. **用户确认优先**：涉及合并到 main、关闭他人请求、修改协作规则、仓库权限/分支保护、或超出当前任务的写操作，若不确定先询问用户或验收负责人；模块 agent 不得自行决定范围变更。
10. **变更请求不走 PR**：功能模块不能通过发 PR 的方式强行推进未批准的越界需求；验收负责人发现此类 PR 应关闭并引导走 Issue 变更请求流程。

---

## 6. 模板与约定

### 6.1 分支与提交

- 分支：`feat/<module>-<简述>`、`fix/<module>-<简述>`、`docs/<简述>`、`test/<module>-<简述>`、`chore/<简述>`；模块：`core/workbench/agent/frontend/app/docs`。
- 提交：Conventional Commits（`feat(core): ...`、`fix(workbench): ...`、`docs: ...`）；一次提交聚焦一个主题。
- 合并：默认 **squash merge** 到 `main`（PR 标题符合提交规范；验收负责人执行）。

### 6.2 PR 模板（`.github/PULL_REQUEST_TEMPLATE.md`）

```
## 关联
- FR/BR/UC：
- Issue/变更请求：

## 变更内容
- 负责模块：
- 改动摘要：
- 影响文件/模块：

## 文档与契约
- [ ] 已同步 docs/openapi.yaml / api-design.md（如涉及接口）
- [ ] 已同步 docs/database-design.md / Flyway 迁移（如涉及库表）
- [ ] 已同步 docs/ui-design.md / design-tokens.json（如涉及 UI）
- [ ] 其他文档更新：

## 验证证据
- [ ] 后端 mvn -B verify（单测/ArchUnit/集成）
- [ ] 前端 lint / typecheck / test:unit / build
- [ ] E2E / 契约 / 迁移验证
- 实际命令与结果：
- 截图/录屏（前端）：

## 风险与回滚

## 自检
- [ ] 未修改 prototype/；未引入未批准依赖；未提交密钥/构建产物
- [ ] 只修改自己负责模块（或已获跨模块批准）
- [ ] 功能符合当前已批准需求/变更请求
```

### 6.3 变更请求 Issue 模板（`.github/ISSUE_TEMPLATE/change_request.md`）

```
---
name: Change Request
about: 功能模块发现越界/新需求/设计冲突时提交，由验收负责人评估排期
title: "[CR] "
labels: change-request
---

## 提出方
- 负责模块/角色：
- 关联任务/FR/BR/UC：

## 需要的变更
- 类型：新需求 / 改动其他模块 / 接口或库表变更 / 设计调整 / 其他
- 摘要：
- 为什么必须做（不做的影响/阻塞）：

## 建议方案（可选）
- 涉及模块/契约/表/页面：
- 备选方案：

## 影响与风险
- 是否影响 OpenAPI / 数据库迁移 / UI 设计 / 权限/安全/审计：
- 优先级建议：

## 验收负责人评估（由验收角色填写）
- 结论：接受（当前迭代）/ 纳入下一轮 / 驳回 / 重复
- 理由与安排：
```

### 6.4 标签/里程碑（建议由验收负责人/用户在 GitHub 创建）

- `change-request`（变更请求）
- `next-iteration`（已接受但下轮实现）
- `module:core` / `module:workbench` / `module:agent` / `module:frontend` / `module:docs`
- `bug`、`docs`、`blocked`、`priority:P0` / `priority:P1`
- 如仓库尚未创建标签：标题前缀 `[CR]`/`[bug]` 仍必须使用，验收负责人/用户创建标签后补打。

---

## 7. 异常与升级

| 情况 | 处理 |
|---|---|
| MCP 未配置/工具不可用/401/403 | 停止写操作，报告失败操作与所需最小权限，请用户配置 MCP/token；不要索取明文 token 写入仓库/聊天 |
| 功能模块不确定归属/越界 | 停止实现，按 AGENTS §0 先向用户确认模块；越界变更按 §4.2 提 Issue |
| 验收负责人发现 PR 越界/不必要 | 评论说明并关闭/拒绝；引导走变更请求；不合并 |
| PR 合并冲突/门禁失败 | 作者修复/补测试/更新文档；验收不得带 S0/S1 或未通过门禁合并；大冲突升级用户 |
| 安全/密钥泄露 | 立即停止、通知用户轮换密钥、清理泄露内容、保留记录；不得继续复用泄露凭据 |
| 用户与验收意见不一致 | 以用户最终决定为准；更新文档/Issue 记录决定 |
| 文档冲突/规则不清 | 按 AGENTS §3 先停下更新文档并询问用户；不自行选择 |

---

## 8. 与现有文档的关系

- 角色/模块确认硬性规则：`AGENTS.md` §0。
- 分支/编码/安全/测试约束：`docs/development-constraints.md`（本文件补充 GitHub MCP/Issue 变更请求/验收合并协作流程）。
- 门禁/缺陷/发布验收：`docs/acceptance-gates.md`（合并前必须满足相应门禁与 PR 自检；验收负责人按此把关）。
- 本文件变更需由验收角色/用户评审；不得由功能模块单方面修改流程给自己放权。
