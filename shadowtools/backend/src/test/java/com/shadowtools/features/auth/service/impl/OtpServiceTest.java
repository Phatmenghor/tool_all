package com.shadowtools.features.auth.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.dto.request.OtpSendRequest;
import com.shadowtools.features.auth.service.OtpService.IssuedOtp;
import com.shadowtools.features.middleware.mail.service.EmailService;
import com.shadowtools.features.middleware.mail.service.impl.EmailServiceImpl;
import com.shadowtools.shared.component.SecretGenerator;
import com.shadowtools.shared.constants.AuthConstants;
import com.shadowtools.support.FakeRedis;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

/** OTP rules on the in-memory store with a controllable clock (no Redis, no sleeping). */
@ExtendWith(OutputCaptureExtension.class)
class OtpServiceTest {

    /** A clock the test can move forward. */
    static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-12-05T08:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private MutableClock clock;
    private OtpServiceImpl otp;
    private static final String EMAIL = "Person@Example.com";

    @BeforeEach
    void setUp() {
        clock = new MutableClock();
        otp = new OtpServiceImpl(new FakeRedis(clock));
    }

    private BusinessException fails(Runnable r, int status, String code) {
        BusinessException e = assertThrows(BusinessException.class, r::run);
        assertEquals(status, e.getStatus().value());
        assertEquals(code, e.getErrorCode());
        return e;
    }

    @Test
    void validCodeWorksOnceAndIsStoredHashed() {
        IssuedOtp issued = otp.issue(EMAIL, "REGISTER");
        assertEquals(300, issued.getExpiresInSeconds());
        assertTrue(issued.getCode().matches("\\d{6}"));
        String stored = otp.storedCode("person@example.com", "REGISTER");
        assertNotNull(stored);
        assertFalse(stored.contains(issued.getCode()), "plaintext code must never be stored");
        assertTrue(stored.matches("[A-Za-z0-9+/=]+:[0-9a-f]{64}"), stored); // salt : sha-256
        otp.verify(
                "  person@EXAMPLE.com ",
                issued.getCode(),
                "register"); // email + purpose are normalised
        fails(
                () -> otp.verify(EMAIL, issued.getCode(), "REGISTER"),
                400,
                "OTP_EXPIRED_OR_INVALID"); // single use
    }

    @Test
    void codeIsBoundToItsPurpose() {
        IssuedOtp issued = otp.issue(EMAIL, "REGISTER");
        fails(
                () -> otp.verify(EMAIL, issued.getCode(), "FORGOT_PASSWORD"),
                400,
                "OTP_EXPIRED_OR_INVALID");
    }

    @Test
    void expiresAfterFiveMinutes() {
        IssuedOtp issued = otp.issue(EMAIL, "REGISTER");
        clock.advance(Duration.ofMinutes(4).plusSeconds(59));
        otp.verify(EMAIL, issued.getCode(), "REGISTER"); // still valid just before 5 minutes
        IssuedOtp second = otp.issue("other@example.com", "REGISTER");
        clock.advance(Duration.ofMinutes(5).plusSeconds(1));
        fails(
                () -> otp.verify("other@example.com", second.getCode(), "REGISTER"),
                400,
                "OTP_EXPIRED_OR_INVALID");
    }

    @Test
    void wrongCodesReportAttemptsRemaining() {
        IssuedOtp issued = otp.issue(EMAIL, "REGISTER");
        String bad = issued.getCode().equals("000000") ? "111111" : "000000";
        BusinessException one = fails(() -> otp.verify(EMAIL, bad, "REGISTER"), 400, "OTP_INVALID");
        assertTrue(one.getMessage().contains("2 attempts remaining"), one.getMessage());
        BusinessException two = fails(() -> otp.verify(EMAIL, bad, "REGISTER"), 400, "OTP_INVALID");
        assertTrue(two.getMessage().contains("1 attempt remaining"), two.getMessage());
        otp.verify(
                EMAIL,
                issued.getCode(),
                "REGISTER"); // the right code still works after 2 misses, and clears the counter
        IssuedOtp again = (clockAdvanceThenIssue());
        String bad2 = again.getCode().equals("000000") ? "111111" : "000000";
        BusinessException fresh =
                fails(() -> otp.verify(EMAIL, bad2, "REGISTER"), 400, "OTP_INVALID");
        assertTrue(
                fresh.getMessage().contains("2 attempts remaining"),
                "counter was cleared by the success");
    }

    private IssuedOtp clockAdvanceThenIssue() {
        clock.advance(Duration.ofSeconds(61)); // past the resend cooldown
        return otp.issue(EMAIL, "REGISTER");
    }

    @Test
    void thirdWrongCodeBansTheEmailForADay() {
        IssuedOtp issued = otp.issue(EMAIL, "REGISTER");
        String bad = issued.getCode().equals("000000") ? "111111" : "000000";
        fails(() -> otp.verify(EMAIL, bad, "REGISTER"), 400, "OTP_INVALID");
        fails(() -> otp.verify(EMAIL, bad, "REGISTER"), 400, "OTP_INVALID");
        BusinessException ban =
                fails(() -> otp.verify(EMAIL, bad, "REGISTER"), 429, "OTP_EMAIL_BANNED");
        assertTrue(ban.getMessage().contains("24 hours"), ban.getMessage());
        // the active code was deleted and even the right one is refused, as is sending a new one
        fails(() -> otp.verify(EMAIL, issued.getCode(), "REGISTER"), 429, "OTP_EMAIL_BANNED");
        clock.advance(Duration.ofSeconds(61)); // cooldown over, ban still on
        fails(() -> otp.issue(EMAIL, "REGISTER"), 429, "OTP_EMAIL_BANNED");
        fails(
                () -> otp.issue(EMAIL.toUpperCase(), "FORGOT_PASSWORD"),
                429,
                "OTP_EMAIL_BANNED"); // per email, every purpose
        clock.advance(
                Duration.ofHours(
                        22)); // 22 h 1 min after the ban: still banned, with the remaining time in
        // the message
        BusinessException still =
                fails(() -> otp.issue(EMAIL, "REGISTER"), 429, "OTP_EMAIL_BANNED");
        assertTrue(still.getMessage().contains("hour"), still.getMessage());
        clock.advance(Duration.ofHours(2)); // more than 24 h after the ban
        IssuedOtp back = otp.issue(EMAIL, "REGISTER");
        otp.verify(EMAIL, back.getCode(), "REGISTER");
        // another email was never affected
        otp.issue("someone.else@example.com", "REGISTER");
    }

    @Test
    void expiredOrMissingChallengesDoNotBlockTheRecipient() {
        fails(() -> otp.verify(EMAIL, "123456", "REGISTER"), 400, "OTP_EXPIRED_OR_INVALID");
        fails(() -> otp.verify(EMAIL, "123456", "REGISTER"), 400, "OTP_EXPIRED_OR_INVALID");
        IssuedOtp issued = otp.issue(EMAIL, "REGISTER");
        clock.advance(Duration.ofMinutes(6));
        fails(() -> otp.verify(EMAIL, issued.getCode(), "REGISTER"), 400, "OTP_EXPIRED_OR_INVALID");
        IssuedOtp fresh = otp.issue(EMAIL, "REGISTER");
        otp.verify(EMAIL, fresh.getCode(), "REGISTER");
    }

    @Test
    void resendCooldownIs60Seconds() {
        otp.issue(EMAIL, "REGISTER");
        BusinessException e = fails(() -> otp.issue(EMAIL, "REGISTER"), 429, "OTP_COOLDOWN");
        assertTrue(
                e.getMessage().contains("60 seconds") || e.getMessage().contains("seconds"),
                e.getMessage());
        clock.advance(Duration.ofSeconds(59));
        fails(() -> otp.issue(EMAIL, "REGISTER"), 429, "OTP_COOLDOWN");
        clock.advance(Duration.ofSeconds(2));
        assertNotNull(otp.issue(EMAIL, "REGISTER"));
        // a different email has its own cooldown
        assertNotNull(otp.issue("b@example.com", "REGISTER"));
    }

    @Test
    void newCodeReplacesTheOldOne() {
        IssuedOtp first = otp.issue(EMAIL, "REGISTER");
        clock.advance(Duration.ofSeconds(61));
        IssuedOtp second = otp.issue(EMAIL, "REGISTER");
        if (!first.getCode().equals(second.getCode())) {
            assertThrows(
                    BusinessException.class, () -> otp.verify(EMAIL, first.getCode(), "REGISTER"));
        }
        otp.verify(EMAIL, second.getCode(), "REGISTER");
    }

    @Test
    void discardForgetsCodeAndCooldown() {
        otp.issue(EMAIL, "REGISTER");
        otp.discard(EMAIL, "REGISTER");
        assertNotNull(otp.issue(EMAIL, "REGISTER")); // no cooldown left
    }

    @Test
    void missingSmtpDiscardsTheCodeWithoutLoggingIt(CapturedOutput output) {
        String code = "761092";
        StaticListableBeanFactory beans = new StaticListableBeanFactory();
        EmailService mail = new EmailServiceImpl(
                beans.getBeanProvider(JavaMailSender.class), "", "", "test@example.com");
        otp = otpWithMail(beans, mail, code);
        OtpSendRequest request = new OtpSendRequest();
        request.setEmail(EMAIL);

        fails(() -> otp.send(request), 503, "EMAIL_SEND_FAILED");
        fails(() -> otp.verify(EMAIL, code, "REGISTER"), 400, "OTP_EXPIRED_OR_INVALID");
        assertNotNull(otp.issue(EMAIL, "REGISTER"));
        assertFalse(output.getAll().contains(code));
    }

    @Test
    void smtpExceptionsDoNotLogTheirMessage(CapturedOutput output) {
        String code = "783013";
        StaticListableBeanFactory beans = new StaticListableBeanFactory();
        JavaMailSender sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenThrow(new MailSendException("SMTP rejected " + code));
        beans.addBean("sender", sender);
        EmailService mail = new EmailServiceImpl(
                beans.getBeanProvider(JavaMailSender.class),
                "configured",
                "configured",
                "test@example.com");
        otp = otpWithMail(beans, mail, code);
        OtpSendRequest request = new OtpSendRequest();
        request.setEmail(EMAIL);

        fails(() -> otp.send(request), 502, "EMAIL_SEND_FAILED");
        assertFalse(output.getAll().contains(code));
    }

    private OtpServiceImpl otpWithMail(
            StaticListableBeanFactory beans, EmailService mail, String code) {
        beans.addBean("mail", mail);
        SecretGenerator secrets = mock(SecretGenerator.class);
        when(secrets.randomNumericCode(AuthConstants.OTP_CODE_DIGITS)).thenReturn(code);
        when(secrets.randomBytes(anyInt())).thenReturn(new byte[AuthConstants.OTP_SALT_BYTES]);
        return new OtpServiceImpl(
                new FakeRedis(clock), beans.getBeanProvider(EmailService.class), secrets);
    }
}
