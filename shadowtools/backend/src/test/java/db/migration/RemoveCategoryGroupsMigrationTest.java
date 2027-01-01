package db.migration;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class RemoveCategoryGroupsMigrationTest {

    @Test
    void removingGroupsKeepsEveryToolInItsSubcategory() {
        var dataSource = database("v97-remove-groups");
        Flyway.configure().dataSource(dataSource).target("95").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);

        Integer tools = jdbc.queryForObject("select count(*) from tool_definitions", Integer.class);
        Integer links = jdbc.queryForObject("select count(*) from tool_category_links where is_deleted = false", Integer.class);
        Integer groups = jdbc.queryForObject("select count(*) from tool_categories where level = 2", Integer.class);
        assertThat(groups).isPositive();
        assertThat(jdbc.queryForObject("select count(*) from tool_definitions where group_id is not null", Integer.class))
                .isPositive();

        // up to the last schema step before later migrations add tools
        Flyway.configure().dataSource(dataSource).target("98").load().migrate();

        assertThat(jdbc.queryForObject("select count(*) from tool_definitions", Integer.class)).isEqualTo(tools);
        assertThat(jdbc.queryForObject("select count(*) from tool_categories where level = 2", Integer.class)).isZero();
        assertThat(jdbc.queryForObject(
                "select count(*) from information_schema.columns where lower(table_name) = 'tool_definitions' and lower(column_name) = 'group_id'"
                        + " and lower(table_schema) = lower(current_schema())",
                Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                select count(*) from tool_definitions t
                left join tool_categories s on s.id = t.subcategory_id
                where s.id is null or s.level <> 1 or s.parent_id <> t.category_id
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                select count(*) from category_translations x
                where not exists (select 1 from tool_categories c where c.id = x.category_id)
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForObject("""
                select count(*) from tool_category_links l
                where not exists (select 1 from tool_categories c where c.id = l.category_id and c.level <= 1)
                """, Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from tool_category_links where is_deleted = false", Integer.class))
                .isLessThanOrEqualTo(links);
    }

    private static DriverManagerDataSource database(String name) {
        String postgres = System.getenv("TEST_UPGRADE_DB_URL");
        if (postgres != null) {
            String schema = name.replace('-', '_') + "_" + System.nanoTime();
            var admin = new DriverManagerDataSource(postgres, "postgres", System.getenv().getOrDefault("TEST_UPGRADE_DB_PASSWORD", ""));
            new JdbcTemplate(admin).execute("create schema " + schema);
            return new DriverManagerDataSource(postgres + "?currentSchema=" + schema, "postgres", System.getenv().getOrDefault("TEST_UPGRADE_DB_PASSWORD", ""));
        }
        return new DriverManagerDataSource(
                "jdbc:h2:mem:" + name + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "");
    }
}
