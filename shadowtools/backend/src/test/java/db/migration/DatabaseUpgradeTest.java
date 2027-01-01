package db.migration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class DatabaseUpgradeTest {

    @Test
    void populatedUpgradeRetainsHistoricalViolationsAndRejectsNewOnes() {
        var dataSource = database("t08-upgrade");
        Flyway.configure().dataSource(dataSource).target("79").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        UUID feedback = UUID.randomUUID();
        String insertFeedback = """
                insert into tool_feedback (id, created_at, tool_slug, tool_name, rating, message)
                values (?, current_timestamp, 'example', 'Example', ?, 'existing feedback')
                """;
        jdbc.update(insertFeedback, feedback, 9);
        jdbc.update("insert into short_link_clicks_daily values ('legacy-orphan', current_date, 7)");
        jdbc.update("update tool_categories set is_deleted = false where slug = 'other-dev-tools'");

        Flyway.configure().dataSource(dataSource).load().migrate();

        assertThat(jdbc.queryForObject("select rating from tool_feedback where id = ?", Integer.class, feedback))
                .isEqualTo(9);
        assertThat(jdbc.queryForObject("select click_count from short_link_clicks_daily where code = 'legacy-orphan'",
                Long.class)).isEqualTo(7L);
        assertThatThrownBy(() -> jdbc.update(insertFeedback, UUID.randomUUID(), 9))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("insert into short_link_clicks_daily values ('new-orphan', current_date, 1)"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.queryForObject("""
                select is_deleted from category_slug_redirects where old_slug = 'other-dev-tools'
                """, Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("""
                select count(*) from category_slug_redirects
                where old_slug = 'developer-tools' and new_path = 'developer-tools' and is_deleted = false
                """, Integer.class)).isEqualTo(1);

        List<String> related = jdbc.queryForList("""
                select related_slugs from tool_definitions
                where slug in ('pdf-to-word', 'delete-pdf-pages', 'extract-pdf-pages',
                    'rearrange-pdf-pages', 'rotate-pdf', 'protect-pdf', 'unlock-pdf', 'sign-pdf')
                  and related_slugs is not null
                """, String.class);
        assertThat(related).isNotEmpty();
        assertThat(related.stream().flatMap(csv -> List.of(csv.split(",")).stream()).map(String::strip))
                .doesNotContain("pdf-comparison", "html-to-pdf", "text-to-pdf", "pdf-metadata-viewer", "edit-pdf");
        assertThat(jdbc.queryForObject("""
                select limitations from tool_definitions where slug = 'aes-gcm-text-encryptor'
                """, String.class)).doesNotContain("runs on our server");
    }

    @Test
    void emailUpgradeStopsOnCaseDuplicatesWithoutChangingAccounts() {
        var dataSource = database("v88-duplicates");
        Flyway.configure().dataSource(dataSource).target("87").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        UUID first = account(jdbc, "Twin@Example.test");
        UUID second = account(jdbc, "twin@example.test");

        assertThatThrownBy(() -> Flyway.configure().dataSource(dataSource).load().migrate())
                .hasStackTraceContaining("2 accounts share an address")
                .hasStackTraceContaining(first.toString())
                .hasStackTraceContaining(second.toString());

        assertThat(jdbc.queryForList("select email from users where id in (?, ?)", String.class, first, second))
                .containsExactlyInAnyOrder("Twin@Example.test", "twin@example.test");
    }

    @Test
    void emailUpgradeNormalisesStoredAddressesAndKeepsThemUnique() {
        var dataSource = database("v88-normalise");
        Flyway.configure().dataSource(dataSource).target("87").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        UUID mixed = account(jdbc, " Mixed.Case@Example.test");

        Flyway.configure().dataSource(dataSource).load().migrate();

        assertThat(jdbc.queryForObject("select email from users where id = ?", String.class, mixed))
                .isEqualTo("mixed.case@example.test");
        assertThatThrownBy(() -> account(jdbc, "mixed.case@example.test"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> account(jdbc, "MIXED.case@example.test"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void colorToolTitlesBecomeNaturalKhmerAndKeepAdminEdits() {
        var dataSource = database("v89-color-titles");
        Flyway.configure().dataSource(dataSource).target("88").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        String name = "select x.name from tool_translations x join tool_definitions t on t.id = x.tool_id "
                + "where x.locale = 'kh' and t.slug = ?";
        jdbc.update("update tool_translations set name = 'edited by admin' where locale = 'kh' and tool_id in "
                + "(select id from tool_definitions where slug = 'hex-color-picker')");

        Flyway.configure().dataSource(dataSource).load().migrate();

        assertThat(jdbc.queryForObject(name, String.class, "color-picker")).isEqualTo("កម្មវិធីជ្រើសរើសពណ៌");
        assertThat(jdbc.queryForObject(name, String.class, "hex-to-rgb")).isEqualTo("បម្លែង HEX ទៅ RGB");
        assertThat(jdbc.queryForObject(name, String.class, "hex-color-picker")).isEqualTo("edited by admin");
    }

    @Test
    void droppingToolTestingKeepsToolsAndAccounts() {
        var dataSource = database("v96-drop-testing");
        Flyway.configure().dataSource(dataSource).target("95").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        UUID user = account(jdbc, "keeper@example.test");
        Integer tools = jdbc.queryForObject("select count(*) from tool_definitions", Integer.class);
        assertThat(tableCount(jdbc)).isEqualTo(3);

        // up to the last schema step before later migrations add tools
        Flyway.configure().dataSource(dataSource).target("98").load().migrate();

        assertThat(tools).isPositive();
        assertThat(jdbc.queryForObject("select count(*) from tool_definitions", Integer.class)).isEqualTo(tools);
        assertThat(tableCount(jdbc)).isZero();
        assertThat(jdbc.queryForObject("select email from users where id = ?", String.class, user))
                .isEqualTo("keeper@example.test");
    }

    private static Integer tableCount(JdbcTemplate jdbc) {
        return jdbc.queryForObject("""
                select count(*) from information_schema.tables
                where lower(table_name) in ('tool_test_states', 'tool_test_history', 'tool_test_attachments')
                  and table_schema = current_schema()
                """, Integer.class);
    }

    /** The URL may point at a real PostgreSQL through TEST_UPGRADE_DB_URL, with one schema per test. */
    private static DriverManagerDataSource database(String name) {
        String postgres = System.getenv("TEST_UPGRADE_DB_URL");
        if (postgres != null) {
            String schema = name.replace('-', '_') + "_" + System.nanoTime();
            var admin = new DriverManagerDataSource(postgres, "postgres", "");
            new JdbcTemplate(admin).execute("create schema " + schema);
            return new DriverManagerDataSource(postgres + "?currentSchema=" + schema, "postgres", "");
        }
        return new DriverManagerDataSource(
                "jdbc:h2:mem:" + name + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
    }

    private static UUID account(JdbcTemplate jdbc, String email) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into users (id, created_at, email, password, full_name, role, status)
                values (?, current_timestamp, ?, 'x', 'Upgrade', 'ADMIN', 'ACTIVE')
                """, id, email);
        return id;
    }
}
