# Flyway migrations

实现阶段将 `database/01_schema.sql` 转换为 `V1__baseline.sql`（去掉 `CREATE DATABASE`、`USE`、`DROP TABLE` 等 dev 初始化语句）后放入本目录。
后续数据库变更使用 `V{n}__{description}.sql` 增量脚本；样例数据 `database/02_seed_sample.sql` 不进入生产迁移。
