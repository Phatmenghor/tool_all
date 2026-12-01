package com.shadowtools.features.subscription.service;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.subscription.models.SubscriptionPlan;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Optional;

/** Resolves the plan limits (file size, pages, premium tools, ads) that apply to the caller. */
@Service
@RequiredArgsConstructor
public class PlanLimitService {

    public record Limits(String plan, int maxFileMb, int maxPages, boolean adsEnabled, boolean premiumTools, boolean batchEnabled, boolean authenticated) {}

    private final SubscriptionPlanRepository planRepository;
    private final AppProperties props;

    public SubscriptionPlan planFor(Optional<User> user) {
        return user.map(User::getPlan).flatMap(planRepository::findByCode).orElseGet(this::defaultPlan);
    }

    /** The cheapest active plan is the default (new accounts and anonymous visitors). */
    public SubscriptionPlan defaultPlan() {
        return planRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .min(java.util.Comparator.comparingInt(SubscriptionPlan::getPriceCents))
                .orElseThrow(() -> new IllegalStateException("No subscription plans are configured"));
    }

    public String defaultPlanCode() { return defaultPlan().getCode(); }

    public SubscriptionPlan requirePlan(String code) {
        return planRepository.findByCode(code == null ? "" : code.trim().toUpperCase())
                .orElseThrow(() -> BusinessException.badRequest("Unknown plan: " + code, "PLAN_NOT_FOUND", null));
    }

    public Limits limits(Optional<User> user) {
        SubscriptionPlan p = planFor(user);
        return new Limits(p.getCode(), p.getMaxFileMb(), p.getMaxPages(), Boolean.TRUE.equals(p.getAdsEnabled()),
                Boolean.TRUE.equals(p.getPremiumTools()), Boolean.TRUE.equals(p.getBatchEnabled()), user.isPresent());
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
