# Flyway migrations

应用从 `classpath:db/migration` 加载迁移。空库由 V1 建表，V2 补充消息防重字段。后续变更新增版本，版本号先与验收负责人协调。禁止重写已执行的文件。样例数据单独导入测试库，见 [数据库说明](../../../../../../../database/README.md)。
