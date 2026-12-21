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
public interface ProcessingLimitService {

    record Limits(int maxFileMb, int maxPages, boolean batchEnabled, boolean authenticated, int maxBatchMb, int maxBatchOutputMb) {}

    Limits limits(Optional<User> user);

    /** Highest render resolution the worker may use (passed to it with every job). */
    int maxDpi();

    /** Stable identifier of the caller for job records: the user id, or a salted hash of the visitor's IP. */
    String subjectKey(Optional<User> user, String ip);
}
