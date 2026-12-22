package com.shadowtools.features.usage.component;

import com.shadowtools.config.AppProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Tells guests apart with a salted hash of their address; the address itself is never stored. */
@Component
@RequiredArgsConstructor
public class GuestKeyHasher {

    private static final int KEY_LENGTH = 32;

    private final AppProperties props;

    public String hash(String ip) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(
                    (props.getSite().getIpHashSalt() + "|" + (ip == null ? "" : ip))
                            .getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(md.digest()).substring(0, KEY_LENGTH);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
