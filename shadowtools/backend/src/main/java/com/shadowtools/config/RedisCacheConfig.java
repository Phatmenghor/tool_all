package com.shadowtools.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.fasterxml.jackson.module.paramnames.ParameterNamesModule;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.shared.constants.CacheNames;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.cache.RedisCacheManagerBuilderCustomizer;
import org.springframework.cache.Cache;
import org.springframework.cache.annotation.CachingConfigurer;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;

import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Configures typed Jackson Redis caching for catalog DTOs with a fail-open error handler so
 * temporary Redis issues fall back to PostgreSQL.
 */
@Configuration
@EnableCaching
@Slf4j
public class RedisCacheConfig implements CachingConfigurer {

    private static final Duration DEFAULT_CACHE_TTL = Duration.ofSeconds(60);
    private static final Duration CATEGORY_CACHE_TTL = Duration.ofMinutes(5);
    private static final Duration TOOL_DETAIL_CACHE_TTL = Duration.ofMinutes(2);
    private static final Duration HIGHLIGHTED_TOOLS_CACHE_TTL = Duration.ofMinutes(1);
    private static final Duration SETTINGS_CACHE_TTL = Duration.ofMinutes(5);
    private static final String CACHE_KEY_PREFIX = "shadowtools:";

    /**
     * NOTE: deliberately NOT {@code @ConditionalOnBean(RedisConnectionFactory.class)}. On a
     * user @Configuration that condition is evaluated before Spring Boot's Redis auto-configuration
     * has registered the connection factory, so it was always false: the customizer vanished and
     * Boot fell back to its default JDK value serializer, which cannot write our (non-Serializable)
     * DTOs and failed with "Cannot serialize" on every sync=true @Cacheable call. The customizer is
     * only consumed when Boot builds a RedisCacheManager, so registering it unconditionally is
     * harmless for other cache types.
     */
    @Bean
    public RedisCacheManagerBuilderCustomizer redisCacheManagerBuilderCustomizer() {
        ObjectMapper om = cacheMapper();

        JavaType categoryListType =
                om.getTypeFactory().constructCollectionType(List.class, CategorySummary.class);
        JavaType toolListType =
                om.getTypeFactory().constructCollectionType(List.class, ToolSummary.class);
        JavaType settingsMapType =
                om.getTypeFactory()
                        .constructMapType(Map.class, String.class, String.class);

        return builder ->
                builder.cacheDefaults(
                                jsonConfig(om, om.constructType(Object.class), DEFAULT_CACHE_TTL))
                        .withCacheConfiguration(
                                CacheNames.CATEGORIES,
                                jsonConfig(om, categoryListType, CATEGORY_CACHE_TTL))
                        .withCacheConfiguration(
                                CacheNames.TOOL_DETAIL,
                                jsonConfig(
                                        om,
                                        om.constructType(ToolDetail.class),
                                        TOOL_DETAIL_CACHE_TTL))
                        .withCacheConfiguration(
                                CacheNames.POPULAR_TOOLS,
                                jsonConfig(om, toolListType, HIGHLIGHTED_TOOLS_CACHE_TTL))
                        .withCacheConfiguration(
                                CacheNames.RECENT_TOOLS,
                                jsonConfig(om, toolListType, HIGHLIGHTED_TOOLS_CACHE_TTL))
                        .withCacheConfiguration(
                                CacheNames.PUBLIC_SETTINGS,
                                jsonConfig(om, settingsMapType, SETTINGS_CACHE_TTL));
    }

    /**
     * The exact mapper used for every cache value (package-visible so the unit test round-trips
     * with the same settings).
     */
    static ObjectMapper cacheMapper() {
        return new ObjectMapper()
                .registerModule(new ParameterNamesModule())
                .registerModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }

    /** The exact serializer used for a cache whose values have the given type. */
    static Jackson2JsonRedisSerializer<Object> valueSerializer(ObjectMapper om, JavaType type) {
        return new Jackson2JsonRedisSerializer<>(om, type);
    }

    private static RedisCacheConfiguration jsonConfig(
            ObjectMapper om, JavaType type, Duration ttl) {
        return RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(ttl)
                .disableCachingNullValues()
                .prefixCacheNameWith(CACHE_KEY_PREFIX)
                .serializeValuesWith(
                        RedisSerializationContext.SerializationPair.fromSerializer(
                                valueSerializer(om, type)));
    }

    @Override
    public CacheErrorHandler errorHandler() {
        return new CacheErrorHandler() {
            @Override
            public void handleCacheGetError(RuntimeException ex, Cache cache, Object key) {
                log.warn(
                        "Redis cache GET failed cache={} key={} err={}",
                        cache.getName(),
                        key,
                        ex.getMessage());
            }

            @Override
            public void handleCachePutError(
                    RuntimeException ex, Cache cache, Object key, Object value) {
                log.warn(
                        "Redis cache PUT failed cache={} key={} err={}",
                        cache.getName(),
                        key,
                        ex.getMessage());
            }

            @Override
            public void handleCacheEvictError(RuntimeException ex, Cache cache, Object key) {
                log.warn(
                        "Redis cache EVICT failed cache={} key={} err={}",
                        cache.getName(),
                        key,
                        ex.getMessage());
            }

            @Override
            public void handleCacheClearError(RuntimeException ex, Cache cache) {
                log.warn(
                        "Redis cache CLEAR failed cache={} err={}",
                        cache.getName(),
                        ex.getMessage());
            }
        };
    }
}
