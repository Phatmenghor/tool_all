package com.shadowtools.features.jobs.service;

import com.shadowtools.config.AppProperties;
import com.shadowtools.features.auth.models.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;

/** The platform is free for everyone: one set of technical upload limits from configuration (app.limits.*), the same for every caller. */
@Service
@RequiredArgsConstructor
public class ProcessingLimitService {

    public record Limits(int maxFileMb, int maxPages, boolean batchEnabled, boolean authenticated, int maxBatchMb, int maxBatchOutputMb) {}

    private final AppProperties props;

    public Limits limits(Optional<User> user) {
        AppProperties.Limits l = props.getLimits();
        return new Limits(l.getMaxFileMb(), l.getMaxPages(), l.isBatchEnabled(), user.isPresent(), Math.max(l.getMaxBatchMb(), l.getMaxFileMb()), Math.max(l.getMaxBatchOutputMb(), l.getMaxFileMb() * 4));
    }

    /** Highest render resolution the worker may use (passed to it with every job). */
    public int maxDpi() {
        return props.getLimits().getMaxDpi();
    }

    /** Stable identifier of the caller for job records: the user id, or a salted hash of the visitor's IP. */
    public String subjectKey(Optional<User> user, String ip) {
        return user.map(u -> "user:" + u.getId()).orElseGet(() -> "ip:" + hash(ip));
    }

    private String hash(String ip) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update((props.getSite().getIpHashSalt() + "|" + ip).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(md.digest()).substring(0, 32);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
