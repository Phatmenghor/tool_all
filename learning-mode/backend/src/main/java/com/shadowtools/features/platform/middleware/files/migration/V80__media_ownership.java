package com.shadowtools.features.platform.middleware.files.migration;

import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.stereotype.Component;

/** Registered with Flyway by Spring Boot. Preexisting images have no verified uploader. */
@Component
public class V80__media_ownership extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws Exception {
        try (var statement = context.getConnection().createStatement()) {
            statement.execute("""
                    CREATE TABLE media_ownership (
                        image_id UUID PRIMARY KEY,
                        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
                    )
                    """);
        }
    }
}
