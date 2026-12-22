package com.shadowtools.features.jobs.component;

import com.shadowtools.features.jobs.service.JobService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs the periodic processing-result cleanup. */
@Component
@RequiredArgsConstructor
@Slf4j
public class JobCleanupScheduler {
    private final JobService jobService;

    /** Triggers cleanup of expired job results. */
    @Scheduled(fixedDelayString = "PT1M", initialDelayString = "PT30S")
    public void run() {
        int n = jobService.cleanupExpired();
        if (n > 0) log.info("Expired {} job result(s)", n);
    }
}
