package com.shadowtools.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.shadowtools.features.catalog.dto.CatalogDtos.CategorySummary;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolDetail;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolSummary;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.cache.RedisCacheManagerBuilderCustomizer;
import org.springframework.cache.Cache;
import org.springframework.cache.annotation.CachingConfigurer;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.Jackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;

import java.time.Duration;
import java.util.List;

/**
 * Configures typed Jackson Redis caching for catalog DTOs (records, UUIDs, JsonNode)
 * with a fail-open error handler so temporary Redis issues fall back to PostgreSQL.
 */
@Configuration
@EnableCaching
@Slf4j
public class RedisCacheConfig implements CachingConfigurer {

    /**
     * NOTE: deliberately NOT {@code @ConditionalOnBean(RedisConnectionFactory.class)}. On a user @Configuration that condition is
     * evaluated before Spring Boot's Redis auto-configuration has registered the connection factory, so it was always false: the
     * customizer vanished and Boot fell back to its default JDK value serializer, which cannot write our (non-Serializable) records
     * and failed with "Cannot serialize" on every sync=true @Cacheable call. The customizer is only consumed when Boot builds a
     * RedisCacheManager, so registering it unconditionally is harmless for other cache types.
     */
    @Bean
    public RedisCacheManagerBuilderCustomizer redisCacheManagerBuilderCustomizer() {
        ObjectMapper om = cacheMapper();

        JavaType categoryListType = om.getTypeFactory().constructCollectionType(List.class, CategorySummary.class);
        JavaType toolListType = om.getTypeFactory().constructCollectionType(List.class, ToolSummary.class);
        JavaType settingsMapType = om.getTypeFactory().constructMapType(java.util.Map.class, String.class, String.class);

        return builder -> builder
                .cacheDefaults(jsonConfig(om, om.constructType(Object.class), Duration.ofSeconds(60)))
                .withCacheConfiguration("categories", jsonConfig(om, categoryListType, Duration.ofMinutes(5)))
                .withCacheConfiguration("toolDetail", jsonConfig(om, om.constructType(ToolDetail.class), Duration.ofMinutes(2)))
                .withCacheConfiguration("popularTools", jsonConfig(om, toolListType, Duration.ofMinutes(1)))
                .withCacheConfiguration("recentTools", jsonConfig(om, toolListType, Duration.ofMinutes(1)))
                .withCacheConfiguration("featuredTools", jsonConfig(om, toolListType, Duration.ofMinutes(2)))
                .withCacheConfiguration("publicSettings", jsonConfig(om, settingsMapType, Duration.ofMinutes(5)));
    }

    /** The exact mapper used for every cache value (package-visible so the unit test round-trips with the same settings). */
    static ObjectMapper cacheMapper() {
        return new ObjectMapper()
                .registerModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
    }

    /** The exact serializer used for a cache whose values have the given type. */
    static Jackson2JsonRedisSerializer<Object> valueSerializer(ObjectMapper om, JavaType type) {
        return new Jackson2JsonRedisSerializer<>(om, type);
    }

    private static RedisCacheConfiguration jsonConfig(ObjectMapper om, JavaType type, Duration ttl) {
        return RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(ttl)
                .disableCachingNullValues()
                .prefixCacheNameWith("shadowtools:")
                .serializeValuesWith(RedisSerializationContext.SerializationPair
                        .fromSerializer(valueSerializer(om, type)));
    }

    @Override
    public CacheErrorHandler errorHandler() {
        return new CacheErrorHandler() {
            @Override
            public void handleCacheGetError(RuntimeException ex, Cache cache, Object key) {
                log.warn("Redis cache GET failed cache={} key={} err={}", cache.getName(), key, ex.getMessage());
            }

            @Override
            public void handleCachePutError(RuntimeException ex, Cache cache, Object key, Object value) {
                log.warn("Redis cache PUT failed cache={} key={} err={}", cache.getName(), key, ex.getMessage());
            }

            @Override
            public void handleCacheEvictError(RuntimeException ex, Cache cache, Object key) {
                log.warn("Redis cache EVICT failed cache={} key={} err={}", cache.getName(), key, ex.getMessage());
            }

            @Override
            public void handleCacheClearError(RuntimeException ex, Cache cache) {
                log.warn("Redis cache CLEAR failed cache={} err={}", cache.getName(), ex.getMessage());
            }
        };
    }
}
