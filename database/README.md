# Astra 数据库脚本（步骤 4）

> 对应设计文档：`docs/database-design.md`；表结构以 `01_schema.sql` 为准。

## 文件

| 文件 | 说明 |
|---|---|
| `01_schema.sql` | MySQL 8.0.16+ 建库建表 DDL（库名 `astra`；24 张表；模块前缀 `iam_*/chat_*/audit_*/wb_*/agent_*`） |
| `02_seed_sample.sql` | 样例数据（由 `prototype/chat-data.js`、`prototype/A/events.js` 与原型种子状态转换） |

## 导入（开发/测试环境）

```powershell
# 01_schema.sql 会 DROP 同名表后重建，仅用于开发/测试库，不要对生产库执行
mysql -u root -p < database/01_schema.sql
mysql -u root -p astra < database/02_seed_sample.sql
```

或一次性执行：

```powershell
Get-Content database\01_schema.sql -Raw -Encoding UTF8 | mysql -u root -p
Get-Content database\02_seed_sample.sql -Raw -Encoding UTF8 | mysql -u root -p astra
```

> 说明：`02_seed_sample.sql` 会在 `FOREIGN_KEY_CHECKS=0` 下导入并在末尾恢复，避免 10,000 条消息自引用/多表顺序问题；导入前需保证已执行 `01_schema.sql`。

## 样例数据概览

- 账号 21 个：`U001`~`U020`（业务用户）+ `SA01`（内置系统管理员，`角色=ADMIN`，`平台运维`）
- 默认密码：`Astra@2026`（BCrypt，`$2b$` 哈希；Spring Security `BCryptPasswordEncoder` 可直接校验）
- 部门 6 个、会话 16 个、成员 86 条、消息 10,000 条、@ 提及 825 条
- 事件 43 个、证据 324 条、问题单 33 个（事件目录 19 + 种子 14）、任务 27 个
- Skill 3 个、样例审计 5 条、模型配置 1 条
- `agent_model_config.api_key_encrypted` 为 **占位密文**，调用模型前必须通过服务端重新配置/加密覆盖

## 注意事项

1. `prototype/` 是只读参考，本目录 SQL 是设计基线与样例转换产物；正式 Flyway 迁移脚本统一放在 `backend/astra-app/src/main/resources/db/migration/`（`V{n}__{description}.sql`），后续调整表结构请新增迁移文件并同步更新 `docs/database-design.md` 与本目录基线/样例，不要回改原型。
2. 样例数据剔除原型已确认不用的功能/模拟数据（工单、跨部门授权、身份切换、模拟状态等）。
3. 样例问题答复中无 `mid` 的 8 条模拟回复不伪造消息，仅保留问题单与状态（详见 `docs/database-design.md` §7.2）。
4. 本机如没有 MySQL，可用 Docker 临时验证（需 Docker daemon 运行）：

```powershell
docker run --rm -d --name astra-mysql-test -e MYSQL_ROOT_PASSWORD=test -e MYSQL_DATABASE=astra -p 13306:3306 mysql:8.0
# 等待就绪后：
docker exec -i astra-mysql-test mysql -uroot -ptest < database/01_schema.sql
docker exec -i astra-mysql-test mysql -uroot -ptest astra < database/02_seed_sample.sql
```
