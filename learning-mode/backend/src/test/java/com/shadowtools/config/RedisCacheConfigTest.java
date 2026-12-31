package com.shadowtools.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryCrumb;
import com.shadowtools.features.catalog.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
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
        return ToolSummary.builder()
                .id(UUID.randomUUID())
                .code("T_" + slug)
                .name("Tool " + slug)
                .slug(slug)
                .categorySlug("cat-a")
                .categoryName("Cat A")
                .categoryIcon("Table2")
                .subcategorySlug("sub-a")
                .subcategoryName("Sub A")
                .path("cat-a/sub-a")
                .shortDescription("Short text")
                .strategy("CLIENT_SIDE")
                .engineCode("engine-" + slug)
                .status(ToolStatus.READY)
                .usable(true)
                .featured(true)
                .sortOrder(3)
                .createdAt(LocalDateTime.of(2026, 12, 5, 10, 30, 15))
                .updatedAt(LocalDateTime.of(2026, 12, 5, 11, 0))
                .build();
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
                        CategorySummary.builder()
                                .id(UUID.randomUUID())
                                .code("cat_db")
                                .name("Database Tools")
                                .slug("database-tools")
                                .path("database-tools")
                                .icon("Table2")
                                .description("desc")
                                .status(CategoryStatus.ACTIVE)
                                .childCount(1)
                                .plannedTools(20)
                                .implementedTools(20)
                                .seoTitle("seo")
                                .seoDescription("seo desc")
                                .introContent("intro")
                                .createdAt(LocalDateTime.of(2026, 12, 1, 8, 0))
                                .children(
                                        List.of(
                                                CategorySummary.builder()
                                                        .name("Sub")
                                                        .slug("sub")
                                                        .level(1)
                                                        .build()))
                                .build());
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
                        List.of(tool("b"), tool("c")),
                        List.of(new CategoryCrumb("Cat A", "cat-a", "cat-a", 0)),
                        List.of());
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
