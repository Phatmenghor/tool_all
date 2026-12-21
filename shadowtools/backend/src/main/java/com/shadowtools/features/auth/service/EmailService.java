package com.shadowtools.features.auth.service;

/**
 * Sends transactional emails. Delivery is "SMTP" when a mail account is configured, otherwise the
 * mail is only logged ("LOGGED").
 */
public interface EmailService {

    String sendOtpEmail(String toEmail, String code, String purpose, int expiryMinutes);
}
