package com.shadowtools.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.Clock;

/** Replaces Redis with an in-memory fake in integration tests. */
@TestConfiguration
public class InMemoryRedisConfig {

    @Bean
    @Primary
    public StringRedisTemplate stringRedisTemplate(RedisConnectionFactory factory) {
        FakeRedis redis = new FakeRedis(Clock.systemUTC());
        redis.setConnectionFactory(factory);
        return redis;
    }
}
