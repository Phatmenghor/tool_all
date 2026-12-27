package com.shadowtools.features.shortlink;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.scanner.component.TargetGuard;
import com.shadowtools.features.scanner.config.ScannerProperties;
import com.shadowtools.features.shortlink.component.ShortLinkCodes;
import com.shadowtools.features.shortlink.component.ShortLinkTargetValidator;
import com.shadowtools.features.shortlink.dto.request.ShortLinkCreateRequest;
import com.shadowtools.features.shortlink.models.ShortLink;
import com.shadowtools.features.shortlink.repository.ShortLinkClickRepository;
import com.shadowtools.features.shortlink.repository.ShortLinkRepository;
import com.shadowtools.features.shortlink.service.ShortLinkService;
import com.shadowtools.support.FakeRedis;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.net.UnknownHostException;
import java.time.Clock;
import java.time.LocalDateTime;

/** Limits and rules that need no database or Spring context. */
class ShortLinkServiceTest {

    private ShortLinkRepository repo;
    private FakeRedis redis;
    private ShortLinkService service;
    private ShortLinkTargetValidator validator;

    @BeforeEach
    void setUp() {
        repo = mock(ShortLinkRepository.class);
        redis = new FakeRedis(Clock.systemUTC());
        AppProperties app = new AppProperties();
        AppProperties.Site site = new AppProperties.Site();
        site.setPublicUrl("https://tools.example.org/");
        site.setIpHashSalt("salt");
        app.setSite(site);
        validator = new ShortLinkTargetValidator(
                new TargetGuard(new ScannerProperties(), host -> { throw new UnknownHostException(); }), app, "alt.example.net");
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        service = new ShortLinkService(repo, mock(ShortLinkClickRepository.class), encoder, redis, validator, app, 3, 10);
        when(repo.saveAndFlush(any(ShortLink.class))).thenAnswer(i -> i.getArgument(0));
    }

    private static ShortLinkCreateRequest one(String url) {
        ShortLinkCreateRequest r = new ShortLinkCreateRequest();
        r.setUrl(url);
        return r;
    }

    @Test
    void perClientBudgetIsPerHashedClient() {
        for (int i = 0; i < 3; i++) service.create(one("https://a.example.org/" + i), "192.0.2.1");
        assertThatThrownBy(() -> service.create(one("https://a.example.org/x"), "192.0.2.1"))
                .isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.getErrorCode()).isEqualTo("RATE_LIMITED"));
        service.create(one("https://a.example.org/y"), "192.0.2.2");
    }

    @Test
    void theClientAddressIsNeverAKeyInClearOrStored() {
        service.create(one("https://a.example.org/1"), "192.0.2.77");
        // FakeRedis keeps only what was written: probe the keys it would hold for the raw address
        assertThat(redis.hasKey("shadowtools:shortlink:create:192.0.2.77")).isFalse();
    }

    @Test
    void dailyCapStopsCreationForEveryone() {
        when(repo.countByCreatedAtGreaterThanEqual(any(LocalDateTime.class))).thenReturn(10L);
        assertThatThrownBy(() -> service.create(one("https://a.example.org/"), "192.0.2.3"))
                .isInstanceOfSatisfying(BusinessException.class, e -> {
                    assertThat(e.getStatus().value()).isEqualTo(429);
                    assertThat(e.getErrorCode()).isEqualTo("DAILY_CAP_REACHED");
                });
        when(repo.countByCreatedAtGreaterThanEqual(any(LocalDateTime.class))).thenReturn(9L);
        service.create(one("https://a.example.org/"), "192.0.2.3");
    }

    @Test
    void configuredExtraSelfHostsAreLoops() {
        assertThatThrownBy(() -> validator.validate("https://alt.example.net/s/x")).isInstanceOf(ShortLinkTargetValidator.Rejected.class);
        assertThatThrownBy(() -> validator.validate("https://WWW.tools.example.org/")).isInstanceOf(ShortLinkTargetValidator.Rejected.class);
        assertThat(validator.validate("  https://other.example.org/x  ")).isEqualTo("https://other.example.org/x");
    }

    @Test
    void passwordIsHashedOncePerBatch() {
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode("pw-1234")).thenReturn("$2a$hash");
        AppProperties app = new AppProperties();
        AppProperties.Site site = new AppProperties.Site();
        site.setPublicUrl("https://tools.example.org");
        site.setIpHashSalt("s");
        app.setSite(site);
        ShortLinkService s = new ShortLinkService(repo, mock(ShortLinkClickRepository.class), encoder, redis, validator, app, 100, 100);
        ShortLinkCreateRequest r = new ShortLinkCreateRequest();
        r.setUrls(java.util.List.of("https://a.example.org/1", "https://a.example.org/2", "https://a.example.org/3"));
        r.setPassword("pw-1234");
        assertThat(s.create(r, "192.0.2.9").created()).isEqualTo(3);
        verify(encoder, org.mockito.Mockito.times(1)).encode("pw-1234");
    }

    @Test
    void generatedCodesAreShortLowercaseAndTokensDiffer() {
        for (int i = 0; i < 200; i++) assertThat(ShortLinkCodes.randomCode()).matches("[a-z0-9]{7}");
        assertThat(ShortLinkCodes.newManageToken()).isNotEqualTo(ShortLinkCodes.newManageToken());
        assertThat(ShortLinkCodes.sha256("a")).hasSize(64);
    }
}
