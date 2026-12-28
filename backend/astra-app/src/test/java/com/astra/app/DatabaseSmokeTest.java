package com.astra.app;

import java.nio.file.Path;
import java.sql.DriverManager;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.utility.MountableFile;

import static org.assertj.core.api.Assertions.assertThat;

@EnabledIfSystemProperty(named = "astra.containers", matches = "true")
class DatabaseSmokeTest {
  @Test
  void migrateTwiceThenImportSampleIntoIsolatedDatabase() throws Exception {
    try (var mysql = new MySQLContainer<>("mysql:8.0").withDatabaseName("astra_test")) {
      mysql.start();
      var flyway = Flyway.configure()
          .dataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword()).load();
      flyway.migrate();
      assertThat(flyway.migrate().migrationsExecuted).isZero();
      var seed = Path.of("../../database/02_seed_sample.sql").toAbsolutePath().normalize();
      mysql.copyFileToContainer(MountableFile.forHostPath(seed), "/tmp/seed.sql");
      var result = mysql.execInContainer("sh", "-c",
          "MYSQL_PWD=\"$MYSQL_PASSWORD\" mysql --default-character-set=utf8mb4 "
              + "-u\"$MYSQL_USER\" \"$MYSQL_DATABASE\" < /tmp/seed.sql");
      assertThat(result.getExitCode()).as(result.getStderr()).isZero();
      try (var conn = DriverManager.getConnection(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword());
           var query = conn.createStatement();
           var rows = query.executeQuery("SELECT COUNT(*) FROM chat_message")) {
        assertThat(rows.next()).isTrue();
        assertThat(rows.getInt(1)).isEqualTo(10000);
      }
    }
  }
}
