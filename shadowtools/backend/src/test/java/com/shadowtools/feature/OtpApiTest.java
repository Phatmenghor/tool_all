package com.shadowtools.feature;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.mail.service.EmailService;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

/**
 * The standalone OTP endpoints end to end (mail sending mocked; the code only reaches the mailer).
 */
class OtpApiTest extends AbstractApiTest {

    @MockitoBean EmailService email;

    private MvcResult send(String to) throws Exception {
        return mvc.perform(
                        post("/api/v1/auth/otp/send")
                                .contentType(APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of("email", to, "purpose", "REGISTER"))))
                .andReturn();
    }

    private MvcResult verifyCode(String to, String code) throws Exception {
        return mvc.perform(
                        post("/api/v1/auth/otp/verify")
                                .contentType(APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of(
                                                        "email",
                                                        to,
                                                        "code",
                                                        code,
                                                        "purpose",
                                                        "REGISTER"))))
                .andReturn();
    }

    private String sentCode(String to) {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(email, atLeastOnce()).sendOtpEmail(eq(to), code.capture(), eq("REGISTER"), eq(5));
        return code.getValue();
    }

    @Test
    void sendThenVerifyOnce() throws Exception {
        String to = "otp-" + uid() + "@test.local";
        when(email.sendOtpEmail(anyString(), anyString(), anyString(), anyInt()))
                .thenReturn("LOGGED");
        MvcResult s = send(to);
        assertEquals(200, s.getResponse().getStatus(), s.getResponse().getContentAsString());
        assertTrue(body(s).path("data").path("sent").asBoolean());
        assertEquals(300, body(s).path("data").path("expiresInSeconds").asInt());
        assertEquals("LOGGED", body(s).path("data").path("delivery").asText());
        String code = sentCode(to);
        assertFalse(
                s.getResponse().getContentAsString().contains(code),
                "the code must never be in the HTTP response");

        assertEquals(429, send(to).getResponse().getStatus()); // resend cooldown
        MvcResult ok = verifyCode(to, code);
        assertEquals(200, ok.getResponse().getStatus());
        assertTrue(body(ok).path("data").path("verified").asBoolean());
        assertEquals(400, verifyCode(to, code).getResponse().getStatus()); // single use
    }

    @Test
    void threeWrongCodesBanTheEmail() throws Exception {
        String to = "ban-" + uid() + "@test.local";
        when(email.sendOtpEmail(anyString(), anyString(), anyString(), anyInt()))
                .thenReturn("LOGGED");
        assertEquals(200, send(to).getResponse().getStatus());
        String real = sentCode(to);
        String bad = real.equals("000000") ? "111111" : "000000";
        MvcResult one = verifyCode(to, bad);
        assertEquals(400, one.getResponse().getStatus());
        assertTrue(one.getResponse().getContentAsString().contains("2 attempts remaining"));
        assertEquals(400, verifyCode(to, bad).getResponse().getStatus());
        MvcResult third = verifyCode(to, bad);
        assertEquals(429, third.getResponse().getStatus());
        assertTrue(third.getResponse().getContentAsString().contains("OTP_EMAIL_BANNED"));
        assertEquals(429, verifyCode(to, real).getResponse().getStatus()); // even the right code
        assertEquals(429, send(to).getResponse().getStatus()); // and no new code
    }

    @Test
    void validationAndRegisterStillWork() throws Exception {
        assertEquals(400, send("not-an-email").getResponse().getStatus());
        assertEquals(400, verifyCode("a@test.local", "12").getResponse().getStatus());
        assertNotNull(
                newUser().get("token")); // /register + /login are untouched by the OTP service
    }

    @Test
    void sendFailureDoesNotConsumeTheCooldown() throws Exception {
        String to = "fail-" + uid() + "@test.local";
        when(email.sendOtpEmail(anyString(), anyString(), anyString(), anyInt()))
                .thenThrow(
                        BusinessException.badGateway(
                                "smtp down", "EMAIL_SEND_FAILED"))
                .thenReturn("LOGGED");
        assertEquals(502, send(to).getResponse().getStatus());
        assertEquals(200, send(to).getResponse().getStatus()); // immediately retry-able
    }
}
