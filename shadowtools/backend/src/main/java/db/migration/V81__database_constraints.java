package db.migration;

import java.sql.SQLException;
import java.sql.Statement;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** Protects new writes while retaining historical rows that need a separate data decision. */
public class V81__database_constraints extends BaseJavaMigration {

    private static final Logger LOG = LoggerFactory.getLogger(V81__database_constraints.class);

    @Override
    public void migrate(Context context) throws SQLException {
        var connection = context.getConnection();
        boolean postgres = "PostgreSQL".equals(connection.getMetaData().getDatabaseProductName());
        try (var sql = connection.createStatement()) {
            add(sql, postgres, "favorite_tools", "fk_favorites_user",
                    "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE",
                    "NOT EXISTS (SELECT 1 FROM users u WHERE u.id = t.user_id)");
            add(sql, postgres, "tool_feedback", "fk_feedback_user",
                    "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL",
                    "t.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = t.user_id)");
            add(sql, postgres, "users", "fk_users_role",
                    "FOREIGN KEY (role) REFERENCES roles(code) ON UPDATE CASCADE",
                    "NOT EXISTS (SELECT 1 FROM roles r WHERE r.code = t.role)");
            add(sql, postgres, "short_link_clicks_daily", "fk_short_link_clicks_code",
                    "FOREIGN KEY (code) REFERENCES short_links(code) ON DELETE CASCADE",
                    "NOT EXISTS (SELECT 1 FROM short_links l WHERE l.code = t.code)");
            check(sql, postgres, "tool_feedback", "ck_feedback_rating", "rating BETWEEN 1 AND 5");
            check(sql, postgres, "tool_categories", "ck_category_level", "level BETWEEN 0 AND 2");
            check(sql, postgres, "tool_categories", "ck_category_parent", "parent_id <> id");
            check(sql, postgres, "short_links", "ck_short_link_click_count", "click_count >= 0");
            check(sql, postgres, "short_link_clicks_daily", "ck_short_link_daily_count", "click_count >= 0");
            check(sql, postgres, "tool_usage_logs", "ck_usage_actor", "user_id IS NULL OR guest_key IS NULL");
        }
    }

    private static void check(Statement sql, boolean postgres, String table, String name, String predicate)
            throws SQLException {
        add(sql, postgres, table, name, "CHECK (" + predicate + ")", "NOT (" + predicate + ")");
    }

    private static void add(Statement sql, boolean postgres, String table, String name, String definition,
                            String violations) throws SQLException {
        String alter = "ALTER TABLE " + table;
        String add = alter + " ADD CONSTRAINT " + name + " " + definition;
        // PostgreSQL protects writes before the preflight, so a concurrent write cannot invalidate it.
        if (postgres) sql.execute(add + " NOT VALID");

        boolean dirty;
        try (var rows = sql.executeQuery("SELECT 1 FROM " + table + " t WHERE " + violations + " LIMIT 1")) {
            dirty = rows.next();
        }

        if (dirty) LOG.warn("Existing rows violate {}. They were retained for review.", name);
        if (postgres) {
            if (!dirty) sql.execute(alter + " VALIDATE CONSTRAINT " + name);
        } else {
            sql.execute(add + (dirty ? " NOCHECK" : ""));
        }
    }
}
