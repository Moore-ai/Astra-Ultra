# Flyway migrations

正式 Flyway 迁移目录（`application.yml` 中 `classpath:db/migration`）。实现阶段将 `database/01_schema.sql` 转换为 `V1__baseline.sql`（去掉 `CREATE DATABASE`、`USE`、`DROP TABLE` 等 dev 初始化语句）后放入本目录。
后续数据库变更统一在本目录新增 `V{n}__{description}.sql` 增量脚本；`database/01_schema.sql` / `database/02_seed_sample.sql` 仅作设计基线与样例参考，样例数据不进入生产迁移。
