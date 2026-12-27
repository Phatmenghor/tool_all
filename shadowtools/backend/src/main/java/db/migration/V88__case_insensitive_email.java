package db.migration;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

/**
 * Makes email uniqueness case-insensitive: stored addresses are lower-cased and trimmed, and a
 * check keeps them that way, so the existing uk_users_email constraint covers every spelling.
 * Accounts that already differ only in case are never merged or deleted; the migration stops.
 */
public class V88__case_insensitive_email extends BaseJavaMigration {

    private static final String DUPLICATE_IDS =
            "select id from users where lower(trim(email)) in (select lower(trim(email)) from users"
                    + " group by lower(trim(email)) having count(*) > 1) order by lower(trim(email)), id";

    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        try (Statement statement = connection.createStatement()) {
            List<String> ids = duplicateIds(statement);
            if (!ids.isEmpty()) {
                throw new FlywayException(
                        "Cannot make email uniqueness case-insensitive: " + ids.size()
                                + " accounts share an address that differs only in case or spaces."
                                + " Nothing was changed. Rename or remove the extra accounts, then"
                                + " restart. User ids: " + String.join(", ", ids));
            }
            statement.executeUpdate(
                    "update users set email = lower(trim(email)) where email <> lower(trim(email))");
            statement.execute(
                    "alter table users add constraint ck_users_email_normalized"
                            + " check (email = lower(trim(email)))");
        }
    }

    private static List<String> duplicateIds(Statement statement) throws SQLException {
        List<String> ids = new ArrayList<>();
        try (var rows = statement.executeQuery(DUPLICATE_IDS)) {
            while (rows.next()) ids.add(rows.getString(1));
        }
        return ids;
    }
}
