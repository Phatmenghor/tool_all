package com.shadowtools.features.usage.service;

import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.user.Plan;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.subscription.models.SubscriptionPlan;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import com.shadowtools.features.usage.models.UsageRecord;
import com.shadowtools.features.usage.repository.UsageRecordRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Optional;

/** Daily quota accounting per subject (signed-in user, or anonymous visitor identified by a salted IP hash). */
@Service
@RequiredArgsConstructor
public class UsageService {

    public record Snapshot(String plan, int maxFileMb, int maxPages, int jobsPerDay, int usedToday, int remaining, boolean adsEnabled,
                           boolean premiumTools, boolean batchEnabled, boolean authenticated) {}

    private final UsageRecordRepository usageRepository;
    private final SubscriptionPlanRepository planRepository;
    private final AppProperties props;

    public static LocalDate today() { return LocalDate.now(ZoneOffset.UTC); }

    public String subjectKey(Optional<User> user, String ip) {
        return user.map(u -> "user:" + u.getId()).orElseGet(() -> "ip:" + hash(ip));
    }

    public SubscriptionPlan planFor(Optional<User> user) {
        Plan plan = user.map(User::getPlan).orElse(Plan.FREE);
        return planRepository.findByCode(plan.name()).orElseThrow(() -> new IllegalStateException("Plan not configured: " + plan));
    }

    @Transactional(readOnly = true)
    public Snapshot snapshot(Optional<User> user, String ip) {
        SubscriptionPlan p = planFor(user);
        int used = usageRepository.findBySubjectKeyAndUsageDay(subjectKey(user, ip), today()).map(UsageRecord::getJobsCount).orElse(0);
        return new Snapshot(p.getCode(), p.getMaxFileMb(), p.getMaxPages(), p.getJobsPerDay(), used, Math.max(0, p.getJobsPerDay() - used),
                p.getAdsEnabled(), p.getPremiumTools(), p.getBatchEnabled(), user.isPresent());
    }

    /** Throws 429 when today's allowance is used up. */
    public void assertWithinQuota(Snapshot s) {
        if (s.remaining() <= 0) {
            throw BusinessException.of("You have reached today's limit of " + s.jobsPerDay() + " files for the " + s.plan() + " plan."
                    + (s.authenticated() ? "" : " Sign in or upgrade for more."), org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "QUOTA_EXCEEDED");
        }
    }

    @Transactional
    public void record(String subjectKey, long bytes) {
        LocalDate day = today();
        if (usageRepository.increment(subjectKey, day, bytes) > 0) return;
        try {
            UsageRecord r = new UsageRecord();
            r.setSubjectKey(subjectKey);
            r.setUsageDay(day);
            r.setJobsCount(1);
            r.setBytesIn(bytes);
            usageRepository.saveAndFlush(r);
        } catch (DataIntegrityViolationException raced) {
            usageRepository.increment(subjectKey, day, bytes); // another request created today's row first
        }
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
