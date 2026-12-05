package com.shadowtools.features.auth.service;

/** Sends transactional emails. Delivery is "SMTP" when a mail account is configured, otherwise the mail is only logged ("LOGGED"). */
public interface EmailService {

    /**
     * @param purpose one of REGISTER, FORGOT_PASSWORD, RESET_PASSWORD (anything else gets a generic wording)
     * @return "SMTP" or "LOGGED"
     * @throws com.shadowtools.exception.BusinessException 502 EMAIL_SEND_FAILED when the SMTP server refuses or is unreachable
     */
    String sendOtpEmail(String toEmail, String code, String purpose, int expiryMinutes);
}
