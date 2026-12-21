package com.shadowtools.features.auth.service;

import com.shadowtools.exception.BusinessException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;

/** Sends transactional emails. Delivery is "SMTP" when a mail account is configured, otherwise the mail is only logged ("LOGGED"). */
public interface EmailService {

    String sendOtpEmail(String toEmail, String code, String purpose, int expiryMinutes);
}
