package com.shadowtools.features.testing.dto.response;

/** Counters over the whole matching set; percentages have one decimal. */
public record TestStats(long total, long automatedPassed, long automatedFailed, long manualPassed, long manualFailed,
        long manualPending, long inProgress, long retestRequired, long blocked, long fullyVerified, long remaining,
        double automatedPercent, double manualPercent, double overallPercent) {}
