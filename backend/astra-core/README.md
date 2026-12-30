# astra-core

群聊与基础服务模块（`backend/astra-core`）。当前交付 [ITER 1][core]（#15）生产服务及 M4 系统管理接口：
六个 `core.api` 接口的可注入实现、消息发送幂等（BR-13）、登录/通讯录/会话/消息/上下文/SSE，
以及管理员用户列表、账号启停/角色修改和审计日志只读查询。

## 生产 Bean（供 Agent / Workbench / App 注入）

| 接口/服务 | 实现 | 说明 |
|---|---|---|
| `CurrentUserProvider` | `identity.service.CurrentUserServiceImpl` | `requireActive(userId)` 每次从 `iam_user` 读取当前状态与角色（停用抛 `AUTH_ACCOUNT_DISABLED`，#7 契约）；`requireCurrent()` 从 SecurityContext 取请求身份后重读库。异步任务（如 Agent Run 所有人）直接传 userId，不依赖请求线程。 |
| `AuditService` | `audit.service.AuditServiceImpl` | 只追加 `audit_log`；加入调用者事务（发送与审计同事务回滚）。 |
| `UserDirectoryQuery` | `identity.service.DirectoryService` | 批量用户资料（管理员不进业务目录）；`requireActiveBusinessUser` 校验活跃业务用户。 |
| `ConversationQuery` | `chat.service.ConversationQueryImpl` | 成员资格校验：非成员/不存在 404，管理员 403（#8 契约），停用 401 专用码。 |
| `MessageQuery` | `chat.service.MessageQueryImpl` | `findVisible` 按成员裁剪；`visibleMessages` 取最近 limit 条升序返回（[from,to) 窗口）。 |
| `MessageCommand` | `chat.service.MessageCommandImpl` | BR-13 幂等发送（见下）；事务提交后才推送 SSE。 |
| 系统管理 | `admin.service.AdminUserService`、`admin.service.AuditQueryService`、`admin.service.AdminGuard` | 管理员身份服务层复核（每次读库，非 ADMIN 403）；用户查询/统计、启停、角色修改与保护规则；审计只读筛选分页。 |
| 其他 | `JwtTokenService`（HS256 签发/校验）、`AuthService`（登录）、`ChatQueryService`（列表/详情/游标分页/上下文/单聊）、`ChatStreamService`（SSE）、`ChatEventBus`（进程内事件） | |

## HTTP 接口

`POST /api/auth/login`（BCrypt；密码正确且停用 → 401 `AUTH_ACCOUNT_DISABLED`；账号不存在/密码错误 → 401 `UNAUTHORIZED` 统一文案）、`GET /api/auth/me`、`POST /api/auth/logout`；
`/api/directory/*`（部门/人员搜索/资料卡含共同群聊/群聊列表）；
`GET /api/conversations`（filter=all/group/dm/at + q 搜索 + 分页）、`POST /api/conversations/direct`（获取或创建单聊，`direct_key` 唯一）、`GET /api/conversations/{id}`、`GET|POST /api/conversations/{id}/messages`（游标分页；发送支持 `X-Idempotency-Key`）、`GET /api/messages/{id}`（前后上下文）、`GET /api/chat/stream`（SSE）。

管理员接口（生产安全链限制 `/api/admin/**` 为 `ADMIN`）：

- `GET /api/admin/users`：q/role/status 筛选 + 分页；`stats` 为全量账号统计（角色统计包含停用账号），`total` 为筛选后总数。
- `PATCH /api/admin/users/{userId}/status`：启用/停用；内置管理员不可停用、当前登录账号不可停用；任何导致启用管理员为 0 的变更返回 409。
- `PATCH /api/admin/users/{userId}/role`：修改角色；不能移除最后一个启用中的管理员（409）；当前管理员修改自身角色且仍有其他管理员时允许，旧令牌下一次请求按数据库新角色判断。
- `GET /api/admin/audit-logs`：from/to、actorId、actionType、q、分页；只读；不查询消息表，`detail` 仅返回安全字段白名单。

## BR-13 幂等（技术方案 §3.4）

- 会话行 `FOR UPDATE` 串行发送 → 校验（成员/活跃/引用同会话/@ 活跃成员/长度）。
- 客户端键：`(sender, conversation, client_key_hash)` 查重，保留 24h；完整指纹相符返回原消息 `deduplicated=true`，不符 409。
- 内容窗口：60 秒桶内同正文+同引用去重（`created_at` 实际时间差校验）；intent 指纹为 `[conversationId, replyTo|0, content, 升序去重 mentions, intent]` JSON 的 SHA-256。
- 新消息/提及/去重记录/会话 `last_message_at`/`MESSAGE_SENT` 审计同一事务；`TransactionSynchronization.afterCommit` 后才发布 `message.created`/`conversation.updated`。
- 普通 chat 发送 intent 固定 `chat`、不接收 questionId（#15/FR-MSG-10）；workbench 答复用 `wb:<qid>:<evidence>` intent 在其自身事务内调用。

## 系统管理事务与保护

- 状态/角色变更与对应审计（`ACCOUNT_ENABLED`/`ACCOUNT_DISABLED`/`ACCOUNT_ROLE_CHANGED`）在同一个 `@Transactional` 内；审计写入失败时账号变更回滚。
- 加锁顺序：可能减少启用管理员数量的操作（停用账号、角色改为非 ADMIN）先按 id 升序锁定启用管理员集合，再锁目标账号；启用/提升等不减少管理员的操作只锁目标账号。并发自降级或“角色降级 + 停用”并发时一笔成功、一笔 409，不出现死锁 500。
- 保护规则：内置管理员不可停用；当前登录账号不可停用；不能移除最后一个启用中的 `ADMIN`。
- 用户/角色变更不主动吊销 JWT；生产 `JwtAuthenticationFilter` 每次请求通过 `CurrentUserProvider.requireActive` 重新读库，因此旧令牌下一次请求即按当前状态/角色处理（停用 401、角色不再满足路由 403）。
- 审计 `detail` 仅输出 `changedFields`、`status`、`reasonCode`、`toolName`、`latencyMs`、`affectedCount`；正文、令牌、密钥等其他字段不返回。审计查询为特殊只读接口，不写审计。

## 运行与验证

```powershell
cd backend
mvn -B -pl astra-core -am test                                  # 非容器：M0 夹具测试
mvn -B "-Dastra.containers=true" "-Dapi.version=1.43" verify    # 含真实 MySQL8/Redis7 容器测试
```

测试布局（`src/test`）：

- `CoreApiM0Test` + `support/CoreApiTestDouble`：M0 内存替身（保留；与 #7 契约对齐，停用返回专用错误码）。
- `support/CoreMysqlTestBase`：MySQL8 + Redis7 容器、Flyway 正式迁移建表、样例口径夹具（U008/会话 4/消息 803/U020 非成员/U019 停用/SA01 管理员）。
- `CoreServicesMysqlTest`：六个接口的服务级验证（停用信号、审计落库、成员裁剪、管理员隔离、同键重放/409/窗口去重、非法引用与 @）。
- `AuthChatHttpMysqlTest`：MockMvc + 测试 JWT 过滤器（`support/CoreTestSecurityConfiguration`，镜像 app 安全链）：登录成功/凭据错误/停用/过期 token、错误信封 requestId、管理员 403（含 SSE 不建流）、非成员 404、HTTP 重放与 409、SSE 建流与提交后 `message.created` 推送。
- `AdminHttpMysqlTest`：管理员列表/统计/筛选/分页；401/403；启停与角色修改；旧令牌即时生效；内置管理员/当前账号/最后管理员保护；无效请求；审计筛选分页、只读与敏感 detail 过滤。
- `AdminAuditFailureMysqlTest`：注入失败的 `AuditService`，验证状态和角色变更在审计写入异常时回滚且不留下审计行。
- `AdminConcurrencyMysqlTest`：真实 MySQL 下在 `lockActiveAdmins` 入口设置同步屏障，覆盖两位管理员同时自降级、角色降级与停用并发；验证一笔 200、一笔 409 CONFLICT、无 500，保留 1 位启用管理员、仅新增 1 条成功审计，并核对旧令牌权限变化。

## 真实应用 / 生产安全链验证（2026-12-30）

Docker MySQL8（`02_seed_sample.sql`，21 账号/10000 消息）+ Redis7 下，以 `prod` profile 运行最新 `astra-app`（#25 的生产 `JwtAuthenticationFilter` + `SecurityConfig` + `CurrentUserProvider`），在独立端口 18080 验证：

- 管理员和普通账号登录、错误密码 401、停用账号 401 `AUTH_ACCOUNT_DISABLED`。
- 无 token 访问管理员接口 401 `UNAUTHORIZED`（含 `requestId`），普通业务账号 403 `FORBIDDEN`，管理员 200。
- `GET /api/admin/users`：21 账号统计（active 20 / disabled 1，角色 7/8/5/1）、SA01 内置标记、管理员筛选、部门搜索（4 人）。
- 启用 U019 后其可登录；再次停用后旧令牌访问 `/api/auth/me` → 401 `AUTH_ACCOUNT_DISABLED`。
- 最后一个管理员降级 → 409；提升 U020 后内置管理员停用、当前账号自我停用 → 409；U008 角色改为 ADMIN 后旧令牌业务接口 403、恢复 OPS 后恢复；全部拒绝操作无副作用。
- 审计：`ACCOUNT_DISABLED` + U019 + actorId 筛选命中 1 条，操作人/目标/结果正确；响应不含消息正文、不含 Bearer token；分页、空结果、时间范围筛选通过。

## 已知边界与待协调

- 登录限流（Redis）、审计数据的保留/导出策略属后续迭代；SSE 多实例扩展（Redis Pub/Sub）为 P1 预留。
- 管理员接口沿用既有 OpenAPI 契约，未新增/修改公共契约文件；本次前端管理页真实联调由前端 PR #10 复验。
- M0 内存替身仅用于测试，不得注册到生产上下文。
