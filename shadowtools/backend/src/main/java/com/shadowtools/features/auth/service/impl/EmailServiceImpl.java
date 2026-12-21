package com.shadowtools.features.auth.service.impl;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.service.EmailService;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

/** Sends verification codes using the configured mail transport. */
@Service
@Slf4j
public class EmailServiceImpl implements EmailService {

    private final ObjectProvider<JavaMailSender> mailSender;
    private final String username;
    private final String password;
    private final String from;

    public EmailServiceImpl(
            ObjectProvider<JavaMailSender> mailSender,
            @Value("${spring.mail.username:}") String username,
            @Value("${spring.mail.password:}") String password,
            @Value("${app.mail.from:ShadowTools <noreply@shadowtools.local>}") String from) {
        this.mailSender = mailSender;
        this.username = username == null ? "" : username.trim();
        this.password = password == null ? "" : password.trim();
        this.from = from;
    }

    @Override
    public String sendOtpEmail(String toEmail, String code, String purpose, int expiryMinutes) {
        String action = actionOf(purpose);
        String subject = "Your ShadowTools verification code: " + code;
        String text = text(code, action, expiryMinutes);
        JavaMailSender sender = mailSender.getIfAvailable();
        if (username.isBlank() || password.isBlank() || sender == null) {
            // unconfigured (tests / local dev): show the mail in the log instead of failing
            log.info(
                    "[MAIL NOT SENT - SMTP not configured] to={} subject=\"{}\"\n{}",
                    toEmail,
                    subject,
                    text);
            return "LOGGED";
        }
        try {
            MimeMessage msg = sender.createMimeMessage();
            MimeMessageHelper h = new MimeMessageHelper(msg, true, StandardCharsets.UTF_8.name());
            h.setFrom(new InternetAddress(from.isBlank() ? username : from));
            h.setTo(toEmail);
            h.setSubject(subject);
            h.setText(text, html(code, action, expiryMinutes));
            sender.send(msg);
            log.info("OTP email sent to={} purpose={}", mask(toEmail), purpose);
            return "SMTP";
        } catch (Exception e) {
            log.error("Could not send OTP email to {}: {}", mask(toEmail), e.getMessage());
            throw BusinessException.badGateway(
                    "We could not send the email right now. Please try again in a moment.",
                    "EMAIL_SEND_FAILED");
        }
    }

    private static String actionOf(String purpose) {
        String p = purpose == null ? "" : purpose.toUpperCase();
        return switch (p) {
            case "REGISTER" -> "verify your email address";
            case "FORGOT_PASSWORD", "RESET_PASSWORD" -> "reset your password";
            default -> "verify your request";
        };
    }

    private static String mask(String email) {
        int at = email.indexOf('@');
        return at <= 1 ? "***" : email.charAt(0) + "***" + email.substring(at);
    }

    private static String text(String code, String action, int minutes) {
        return "ShadowTools\n\nUse this code to "
                + action
                + ":\n\n    "
                + code
                + "\n\nThe code expires in "
                + minutes
                + " minutes and works once.\n"
                + "If you didn't request this, you can safely ignore this email. Never share this"
                + " code with anyone.\n";
    }

    /**
     * code is 6 digits and action is one of our fixed phrases, so nothing user-supplied reaches the
     * HTML.
     */
    private static String html(String code, String action, int minutes) {
        return """
        <!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
        <body style="margin:0;padding:24px 12px;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2430">
        <table role="presentation" width="100%%" cellpadding="0" cellspacing="0"><tr><td align="center">
        <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:14px;overflow:hidden">
        <tr><td style="background:#4f46e5;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:700">ShadowTools</td></tr>
        <tr><td style="padding:28px">
        <p style="margin:0 0 8px;font-size:16px">Use this code to %s:</p>
        <p style="margin:16px 0;text-align:center;font-size:36px;font-weight:700;letter-spacing:10px;color:#4f46e5">%s</p>
        <p style="margin:0 0 8px;font-size:14px;color:#b45309"><strong>This code expires in %d minutes</strong> and can be used once.</p>
        <p style="margin:16px 0 0;font-size:13px;color:#6b7280">If you didn&rsquo;t request this, you can safely ignore this email. Never share this code with anyone.</p>
        </td></tr></table></td></tr></table></body></html>
        """
                .formatted(action, code, minutes);
    }
}
