package com.shadowtools.free.features.apikeys.service;

import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.when;

@SpringBootTest(
        properties = {
            "spring.datasource.url=jdbc:h2:mem:expiry;MODE=PostgreSQL",
            "spring.datasource.username=sa",
            "spring.datasource.password="
        })
class ExpiryTest {
    @Autowired ApiKeyService keys;
    @Autowired JdbcTemplate db;
    @MockitoBean Clock clock;

    @Test
    void expiresAtBoundaryAndCleanupIsScoped() {
        long now = 1800000000000L;
        when(clock.millis()).thenReturn(now);
        for (int i = 1; i <= 2; i++) {
            db.update(
                    "insert into"
                        + " boxes(owner_id,digest,suffix,label,description,state,created_at,expires)"
                        + " values(?,?,?,?,?,?,?,?)",
                    "owner",
                    ApiKeyService.hash("fixture" + i),
                    "tail",
                    "box",
                    "",
                    "ACTIVE",
                    now,
                    now + i * ApiKeyService.DAY);
            db.update("insert into edits values(?,?,?,?)", i, "movie/movies", 1, null);
        }
        assertThat(keys.authenticate("fixture1", false)).isEqualTo(1);
        when(clock.millis()).thenReturn(now + ApiKeyService.DAY);
        assertThatThrownBy(() -> keys.authenticate("fixture1", false))
                .hasMessage("API_KEY_EXPIRED");
        assertThat(db.queryForObject("select count(*) from edits", Integer.class)).isEqualTo(2);
        keys.cleanup();
        keys.cleanup();
        assertThat(db.queryForList("select box_id from edits", Long.class)).containsExactly(2L);
        assertThat(keys.authenticate("fixture2", false)).isEqualTo(2);
    }
}
