package com.shadowtools.features.identity.auth.component;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shadowtools.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;

class LoginLockoutOutageTest {
    private LoginLockout lockout;

    @BeforeEach
    void redisIsDown() {
        var down = new RedisConnectionFailureException("test outage");
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        when(redis.hasKey("shadowtools:login:lock:a@example.test")).thenThrow(down);
        when(redis.hasKey("shadowtools:login:lock:b@example.test")).thenThrow(down);
        when(redis.opsForValue()).thenThrow(down);
        when(redis.delete("shadowtools:login:fails:a@example.test")).thenThrow(down);
        lockout = new LoginLockout(redis);
        ReflectionTestUtils.setField(lockout, "maxFailures", 3);
        ReflectionTestUtils.setField(lockout, "windowMinutes", 15L);
    }

    @Test
    void anAddressIsStillLockedAfterRepeatedFailures() {
        for (int i = 0; i < 2; i++) lockout.recordFailure("a@example.test");
        assertThatCode(() -> lockout.assertOpen("a@example.test")).doesNotThrowAnyException();
        lockout.recordFailure("A@example.test ");
        assertThatThrownBy(() -> lockout.assertOpen("a@example.test"))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("15 minutes");
        assertThatCode(() -> lockout.assertOpen("b@example.test")).doesNotThrowAnyException();
    }

    @Test
    void aSuccessfulSignInForgetsTheLocalCount() {
        for (int i = 0; i < 2; i++) lockout.recordFailure("a@example.test");
        lockout.clear("a@example.test");
        lockout.recordFailure("a@example.test");
        assertThatCode(() -> lockout.assertOpen("a@example.test")).doesNotThrowAnyException();
    }
}
