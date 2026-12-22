package com.shadowtools.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Fast, Spring-free round-trip checks of the exact Jackson serializers the Redis caches use. */
class RedisCacheConfigTest {

    private final ObjectMapper om = RedisCacheConfig.cacheMapper();

    private static ToolSummary tool(String slug) {
        return new ToolSummary(
                UUID.randomUUID(),
                "T_" + slug,
                "Tool " + slug,
                slug,
                "cat-a",
                "Cat A",
                "Table2",
                "Short text",
                "WORKER",
                "engine-" + slug,
                ToolStatus.READY,
                true,
                LocalDateTime.of(2026, 12, 5, 10, 30, 15),
                LocalDateTime.of(2026, 12, 5, 11, 0),
                null,
                null);
    }

    @SuppressWarnings("unchecked")
    private <T> T roundTrip(JavaType type, T value) {
        Jackson2JsonRedisSerializer<Object> s = RedisCacheConfig.valueSerializer(om, type);
        byte[] bytes = s.serialize(value);
        assertNotNull(bytes);
        return (T) s.deserialize(bytes);
    }

    @Test
    void categoryListRoundTrips() {
        List<CategorySummary> in =
                List.of(
                        new CategorySummary(
                                UUID.randomUUID(),
                                "cat_db",
                                "Database Tools",
                                "database-tools",
                                "Table2",
                                "desc",
                                CategoryStatus.ACTIVE,
                                20,
                                20,
                                "seo",
                                "seo desc",
                                "intro",
                                LocalDateTime.of(2026, 12, 1, 8, 0),
                                null,
                                null,
                                null));
        JavaType t = om.getTypeFactory().constructCollectionType(List.class, CategorySummary.class);
        assertEquals(in, roundTrip(t, in));
    }

    @Test
    void toolDetailRoundTripsWithJsonNode() throws Exception {
        ToolDetail in =
                new ToolDetail(
                        tool("a"),
                        om.readTree("{\"options\":[{\"name\":\"x\",\"default\":3}]}"),
                        "limits",
                        "t",
                        "d",
                        "k",
                        "https://example.test/a",
                        "1.0",
                        null,
                        om.readTree("{\"mode\":\"fast\"}"),
                        List.of(tool("b"), tool("c")));
        ToolDetail out = roundTrip(om.constructType(ToolDetail.class), in);
        assertEquals(in, out);
        assertEquals(3, out.getDefinition().get("options").get(0).get("default").asInt());
    }

    @Test
    void toolSummaryListAndSettingsMapRoundTrip() {
        List<ToolSummary> in = List.of(tool("a"), tool("b"));
        JavaType lt = om.getTypeFactory().constructCollectionType(List.class, ToolSummary.class);
        assertEquals(in, roundTrip(lt, in));
        Map<String, String> m = Map.of("siteName", "ShadowTools", "lang", "km");
        JavaType mt = om.getTypeFactory().constructMapType(Map.class, String.class, String.class);
        assertEquals(m, roundTrip(mt, m));
    }

    /**
     * Regression: the customizer used to be @ConditionalOnBean, which never matched, so Boot used
     * the JDK serializer ("Cannot serialize").
     */
    @Test
    void customizerBeanIsUnconditional() throws Exception {
        assertFalse(
                RedisCacheConfig.class
                        .getMethod("redisCacheManagerBuilderCustomizer")
                        .isAnnotationPresent(ConditionalOnBean.class));
        assertNotNull(new RedisCacheConfig().redisCacheManagerBuilderCustomizer());
    }
}
