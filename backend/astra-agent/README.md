# Astra Agent 运行说明

## 工作台上下文与分析

服务端逐项验证最多 20 个引用的可见性。模型上下文先列出 eventId、questionId、conversationId、messageId 和对应业务编号，再在 4000 字符内补充详情。消息同时标注所属会话。业务编号仅供展示，例如 XM-1143 对应的 eventId 可以是 38，禁止从编号推算主键。

analyze_event 接收正整数 eventId、questionId，至少提供一个。模型端保留简单 object schema，参数说明标注二选一或同时提供，服务端继续执行校验和权限检查。结果中的 evidenceMessageIds 是可见证据消息的内部 ID。EventContextTest 用 Stub 从实际请求读取主键，运行真实工具并核对第二轮模型输入。

在 backend 目录执行容器门禁。

```powershell
mvn -B "-Dastra.containers=true" "-Dapi.version=1.43" verify
```

## 有界会话摘要

summarize_conversation 在当前用户可读的 conversationId 内查询。timeRange 为 1～365 天，按服务端时钟取 [当前时间减 N 天, 当前时间)，空窗不回退。messageIds 仅接受已知的内部消息 ID（1～50 项），去重后整批校验，缺失、不可见、跨会话统一拒绝。两种条件同时传入时取交集。limit 默认 60，上限 100。

工具记录 readMessageIds、readCount 和可见引用。单条正文最多 500 个 UTF-16 单元。模型侧按序列化后 4000 个 UTF-16 单元计，优先保留已读 ID 和最近的完整条目及对应 refs，必要时缩短首条正文并标记 contentTruncated。shownCount 是实际提供的正文条数，回答只能依据这些正文和引用。模型转录不改变数据库和 SSE 中的实际读取引用。

- COMPLETE 表示指定范围内消息与正文均完整。显式 ID 模式只针对指定集合。
- PARTIAL 表示常规查询触顶（无法确定是否还有数据）、显式集合超过 limit、正文被裁剪或模型预算不足。须说明只覆盖所示摘录，不估计未读总数。
- EMPTY 表示范围内无可见消息，属于成功读取。不得擅自扩大窗口、猜测相邻 ID 或声称已读全会话。

当前没有稳定游标。ConversationSummaryTest 固定时钟为 2026-12-31，使用 1500 条 11 月合成消息验证 7/30 天空窗、365 天部分覆盖、转义和引用。ProductionApprovalMysqlTest 在容器中复核真实 Core 裁剪与工具结果回读。
