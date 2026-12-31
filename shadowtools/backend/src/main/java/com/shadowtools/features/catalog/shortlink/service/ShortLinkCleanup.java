package com.shadowtools.features.catalog.shortlink.service;

import com.shadowtools.features.catalog.shortlink.repository.ShortLinkRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

/** Removes links (and their click counters) 30 days after they expired. */
@Component
@RequiredArgsConstructor
@Slf4j
public class ShortLinkCleanup {

    public static final int RETENTION_DAYS = 30;

    private final ShortLinkRepository links;

    @Scheduled(cron = "${app.short-links.cleanup-cron:0 30 3 * * *}", zone = "UTC")
    @Transactional
    public void run() {
        int removed = purge(LocalDateTime.now(ZoneOffset.UTC));
        if (removed > 0) log.info("Short link cleanup removed {} expired links", removed);
    }

    /** Deletes links that expired more than 30 days before {@code nowUtc}; returns how many. */
    @Transactional
    public int purge(LocalDateTime nowUtc) {
        return links.deleteExpiredBefore(nowUtc.minusDays(RETENTION_DAYS));
    }
}
