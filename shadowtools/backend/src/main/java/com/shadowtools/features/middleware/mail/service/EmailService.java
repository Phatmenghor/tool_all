package com.shadowtools.features.middleware.mail.service;

/** Sends transactional emails over SMTP and reports delivery failures to the caller. */
public interface EmailService {

    String sendOtpEmail(String toEmail, String code, String purpose, int expiryMinutes);
}
