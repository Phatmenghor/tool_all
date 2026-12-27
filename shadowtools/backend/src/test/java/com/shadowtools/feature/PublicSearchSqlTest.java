package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Guards the shape of the public tool search: "status &lt;&gt; ?" on categories makes PostgreSQL's generic
 * plan nested-loop the whole catalog (seen at 10 to 30 seconds per request). H2 cannot show the timing.
 */
@SpringBootTest(
        properties =
                "spring.jpa.properties.hibernate.session_factory.statement_inspector="
                        + "com.shadowtools.feature.PublicSearchSqlTest$Capture")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PublicSearchSqlTest {
    private static final List<String> SQL = new CopyOnWriteArrayList<>();

    public static class Capture implements StatementInspector {
        @Override
        public String inspect(String sql) {
            SQL.add(sql);
            return sql;
        }
    }

    @Autowired private MockMvc mvc;

    @Test
    void categoryVisibilityIsAskedAsAnInList() throws Exception {
        SQL.clear();
        mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON).content("{\"pageSize\":5}"))
                .andExpect(status().isOk());
        List<String> searches = SQL.stream().filter(s -> s.contains("from tool_definitions") && s.contains(".published and ")).toList();
        assertThat(searches).isNotEmpty().allSatisfy(
                sql -> assertThat(sql).containsPattern("\\.status in \\(\\?,\\?\\)").doesNotContainPattern("status\\s*(<>|!=)"));
    }
}
