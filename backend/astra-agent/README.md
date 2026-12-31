# Astra Agent 运行说明

## 工作台上下文与分析

服务端逐项验证最多 20 个引用的可见性。模型上下文先列出 eventId、questionId、conversationId、messageId 和对应业务编号，再在 4000 字符内补充详情。消息同时标注所属会话。业务编号仅供展示，例如 XM-1143 对应的 eventId 可以是 38，禁止从编号推算主键。

analyze_event 接收正整数 eventId、questionId，至少提供一个。模型端保留简单 object schema，参数说明标注二选一或同时提供，服务端继续执行校验和权限检查。结果中的 evidenceMessageIds 是可见证据消息的内部 ID。EventContextTest 用 Stub 从实际请求读取主键，运行真实工具并核对第二轮模型输入。

在 backend 目录执行容器门禁。

```powershell
mvn -B "-Dastra.containers=true" "-Dapi.version=1.43" verify
```
