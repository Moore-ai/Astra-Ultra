# Astra Backend（Maven 多模块骨架）

依据 `docs/domain-model.md`、`docs/technical-design.md` 创建；当前仅搭好模块与包目录骨架，业务代码待步骤 5/7 评审后按里程碑实现。

## 模块

| 模块 | 职责 | 允许依赖 |
|---|---|---|
| `astra-common` | 统一响应/错误码/CurrentUser/公共工具 | 无 |
| `astra-core` | 认证/账号/部门/通讯录、会话/消息、审计服务 | common |
| `astra-workbench` | 事件/证据/问题单/任务/个人待办领域 + 工作台读模型/答复编排 | core、common |
| `astra-agent` | Agent Harness、Tool 注册与审批、Skill、模型配置、SSE | core、workbench、common |
| `astra-app` | Spring Boot 启动装配、安全、全局异常、配置、Flyway、部署入口 | 全部 |

依赖方向必须保持单向：`app → agent/workbench/core`、`agent → workbench/core`、`workbench → core`、`core → common`。

## 开发前

1. 阅读 `AGENTS.md` 与 `docs/` 下需求/领域/数据库/技术方案/OpenAPI 文档；
2. 启动 MySQL 8 + Redis（或按 `docs/technical-design.md` 的 Docker Compose 方案）；
3. 初始化数据库：`database/01_schema.sql`（实现阶段改为 Flyway V1）；
4. `mvn -pl astra-app -am spring-boot:run`（需 Maven 3.9+、JDK 17）。

## 当前骨架

- 父 `pom.xml` 管理版本（Spring Boot 3.3.5、MyBatis-Plus 3.5.9、JJWT 0.12.6、Springdoc 2.6.0）；
- 模块包结构由 `package-info.java` 标注，尚未实现 Controller/Service/Mapper；
- `astra-app/src/main/resources/db/migration` 为 Flyway 迁移目录（待放 V1 baseline）；
- 尚未接入 ArchUnit/单元测试/CI，按步骤 7 约束文档补充。
