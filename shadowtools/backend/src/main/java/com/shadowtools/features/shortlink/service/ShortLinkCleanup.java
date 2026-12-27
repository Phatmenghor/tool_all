package com.shadowtools.features.shortlink.service;

import com.shadowtools.features.shortlink.repository.ShortLinkClickRepository;
import com.shadowtools.features.shortlink.repository.ShortLinkRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

/** Removes links (and their click counters) 30 days after they expired. */
@Component
@RequiredArgsConstructor
@Slf4j
public class ShortLinkCleanup {

    public static final int RETENTION_DAYS = 30;
    private static final int BATCH = 500;

    private final ShortLinkRepository links;
    private final ShortLinkClickRepository clicks;

    @Scheduled(cron = "${app.short-links.cleanup-cron:0 30 3 * * *}", zone = "UTC")
    public void run() {
        int removed = purge(LocalDateTime.now(ZoneOffset.UTC));
        if (removed > 0) log.info("Short link cleanup removed {} expired links", removed);
    }

    /** Deletes links that expired more than 30 days before {@code nowUtc}; returns how many. */
    @Transactional
    public int purge(LocalDateTime nowUtc) {
        List<String> codes = links.findCodesExpiredBefore(nowUtc.minusDays(RETENTION_DAYS));
        int removed = 0;
        for (int i = 0; i < codes.size(); i += BATCH) {
            List<String> batch = codes.subList(i, Math.min(codes.size(), i + BATCH));
            clicks.deleteForCodes(batch);
            removed += links.deleteByCodes(batch);
        }
        return removed;
    }
}
