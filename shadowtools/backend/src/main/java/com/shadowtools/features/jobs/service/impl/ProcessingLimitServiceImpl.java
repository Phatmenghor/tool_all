package com.shadowtools.features.jobs.service.impl;

import com.shadowtools.config.AppProperties;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.jobs.service.ProcessingLimitService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Applies configured processing limits and derives quota subjects. */
@Service
@RequiredArgsConstructor
public class ProcessingLimitServiceImpl implements ProcessingLimitService {

    private final AppProperties props;

    @Override
    public Limits limits(Optional<User> user) {
        AppProperties.Limits l = props.getLimits();
        return new Limits(
                l.getMaxFileMb(),
                l.getMaxPages(),
                l.getBatchEnabled(),
                user.isPresent(),
                Math.max(l.getMaxBatchMb(), l.getMaxFileMb()),
                Math.max(l.getMaxBatchOutputMb(), l.getMaxFileMb() * 4));
    }

    @Override
    public int maxDpi() {
        return props.getLimits().getMaxDpi();
    }

    @Override
    public String subjectKey(Optional<User> user, String ip) {
        return user.map(u -> "user:" + u.getId()).orElseGet(() -> "ip:" + hash(ip));
    }

    private String hash(String ip) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(
                    (props.getSite().getIpHashSalt() + "|" + ip).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(md.digest()).substring(0, 32);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
