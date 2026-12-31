package com.shadowtools.free.shared.component;

import com.shadowtools.free.config.WebIntegrationProperties;
import com.shadowtools.free.shared.constant.HeaderNames;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.stereotype.Component;
import static com.shadowtools.free.exception.ApiException.require;

@Component
public class AccountBridge {
    private final String bridge;

    public AccountBridge(WebIntegrationProperties properties) {
        this.bridge = properties.getBridge();
    }

    public String owner(HttpServletRequest r) {
        String token = r.getHeader(HeaderNames.SERVICE_TOKEN), owner = r.getHeader(HeaderNames.ACCOUNT);
        require(
                bridge.length() >= 32
                        && token != null
                        && MessageDigest.isEqual(
                                bridge.getBytes(StandardCharsets.UTF_8),
                                token.getBytes(StandardCharsets.UTF_8))
                        && owner != null
                        && !owner.isBlank(),
                401,
                "ACCOUNT_REQUIRED");
        return owner;
    }
}
