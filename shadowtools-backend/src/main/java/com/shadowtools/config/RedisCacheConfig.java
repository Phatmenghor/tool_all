package com.shadowtools.config;

import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.shadowtools.features.catalog.dto.CatalogDtos.CategoryDetail;
import com.shadowtools.features.catalog.dto.CatalogDtos.CategorySummary;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolDetail;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolSummary;
import com.shadowtools.features.content.controller.ContentController.BlogDetail;
import com.shadowtools.features.content.controller.ContentController.FaqDto;
import com.shadowtools.features.subscription.models.SubscriptionPlan;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.cache.RedisCacheManagerBuilderCustomizer;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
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

    @Bean
    @ConditionalOnBean(RedisConnectionFactory.class)
    public RedisCacheManagerBuilderCustomizer redisCacheManagerBuilderCustomizer() {
        ObjectMapper om = new ObjectMapper()
                .registerModule(new JavaTimeModule())
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

        JavaType categoryListType = om.getTypeFactory().constructCollectionType(List.class, CategorySummary.class);
        JavaType toolListType = om.getTypeFactory().constructCollectionType(List.class, ToolSummary.class);
        JavaType planListType = om.getTypeFactory().constructCollectionType(List.class, SubscriptionPlan.class);
        JavaType faqListType = om.getTypeFactory().constructCollectionType(List.class, FaqDto.class);
        JavaType settingsMapType = om.getTypeFactory().constructMapType(java.util.Map.class, String.class, String.class);

        return builder -> builder
                .cacheDefaults(jsonConfig(om, om.constructType(Object.class), Duration.ofSeconds(60)))
                .withCacheConfiguration("categories", jsonConfig(om, categoryListType, Duration.ofMinutes(5)))
                .withCacheConfiguration("categoryDetail", jsonConfig(om, om.constructType(CategoryDetail.class), Duration.ofMinutes(2)))
                .withCacheConfiguration("toolDetail", jsonConfig(om, om.constructType(ToolDetail.class), Duration.ofMinutes(2)))
                .withCacheConfiguration("popularTools", jsonConfig(om, toolListType, Duration.ofMinutes(1)))
                .withCacheConfiguration("recentTools", jsonConfig(om, toolListType, Duration.ofMinutes(1)))
                .withCacheConfiguration("featuredTools", jsonConfig(om, toolListType, Duration.ofMinutes(2)))
                .withCacheConfiguration("plans", jsonConfig(om, planListType, Duration.ofMinutes(5)))
                .withCacheConfiguration("faqs", jsonConfig(om, faqListType, Duration.ofMinutes(5)))
                .withCacheConfiguration("publicSettings", jsonConfig(om, settingsMapType, Duration.ofMinutes(5)))
                .withCacheConfiguration("blogDetail", jsonConfig(om, om.constructType(BlogDetail.class), Duration.ofMinutes(2)));
    }

    private static RedisCacheConfiguration jsonConfig(ObjectMapper om, JavaType type, Duration ttl) {
        return RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(ttl)
                .disableCachingNullValues()
                .prefixCacheNameWith("shadowtools:")
                .serializeValuesWith(RedisSerializationContext.SerializationPair
                        .fromSerializer(new Jackson2JsonRedisSerializer<>(om, type)));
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
