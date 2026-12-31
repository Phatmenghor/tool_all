package com.shadowtools.features.engagement.usage.service.impl;

import com.shadowtools.enums.UsageSource;
import com.shadowtools.features.identity.auth.models.User;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.engagement.usage.component.GuestKeyHasher;
import com.shadowtools.features.engagement.usage.component.UsageGuard;
import com.shadowtools.features.engagement.usage.component.UsageToolResolver;
import com.shadowtools.features.engagement.usage.component.UsageWriter;
import com.shadowtools.features.engagement.usage.dto.request.UsageTrackRequest;
import com.shadowtools.features.engagement.usage.dto.response.UsageTrackReceipt;
import com.shadowtools.features.engagement.usage.models.ToolUsageLog;
import com.shadowtools.features.engagement.usage.service.UsageTrackingService;
import com.shadowtools.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * Not transactional on purpose: the insert is its own short transaction, so a duplicate key error
 * from a racing retry cannot poison anything else.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class UsageTrackingServiceImpl implements UsageTrackingService {

    private static final int IP_LENGTH = 45;
    private static final UsageTrackReceipt DUPLICATE = new UsageTrackReceipt(false, "DUPLICATE");
    private static final UsageTrackReceipt REPEAT = new UsageTrackReceipt(false, "REPEAT");
    private static final UsageTrackReceipt UNKNOWN_TOOL =
            new UsageTrackReceipt(false, "UNKNOWN_TOOL");
    private static final UsageTrackReceipt RATE_LIMITED =
            new UsageTrackReceipt(false, "RATE_LIMITED");
    private static final UsageTrackReceipt UNAVAILABLE =
            new UsageTrackReceipt(false, "UNAVAILABLE");
    private static final UsageTrackReceipt RECORDED = new UsageTrackReceipt(true, "RECORDED");

    private final UsageToolResolver resolver;
    private final UsageWriter writer;
    private final UsageGuard guard;
    private final GuestKeyHasher hasher;
    private final SecurityUtils security;

    @Override
    public UsageTrackReceipt track(UsageTrackRequest request, String clientIp) {
        try {
            return record(request, clientIp);
        } catch (RuntimeException e) {
            // Tracking must never break a tool: log it and tell the browser it is fine.
            log.warn("tool usage was not recorded: {}", e.toString());
            guard.release(request.getOpenId());
            return UNAVAILABLE;
        }
    }

    private UsageTrackReceipt record(UsageTrackRequest request, String clientIp) {
        Optional<User> user = security.getCurrentUserOptional();
        boolean staff = security.isAdmin();
        String guestKey = user.isPresent() ? null : hasher.hash(clientIp);
        String actor = user.map(u -> "user:" + u.getId()).orElse("guest:" + guestKey);

        // A retry of an opening that was already stored.
        if (!guard.firstSightingOfOpenId(request.getOpenId())) return DUPLICATE;

        // A script, not a person.
        if (!guard.withinBudget(actor)) return RATE_LIMITED;

        // A tool visitors can open (staff may also open unpublished ones).
        Optional<ToolDefinition> tool = resolver.find(request.getToolSlug(), staff);
        if (tool.isEmpty()) return UNKNOWN_TOOL;

        // A double click, double render or refresh within the repeat window.
        if (!guard.notRepeat(actor, tool.get().getSlug())) return REPEAT;

        ToolUsageLog row = new ToolUsageLog();
        row.setTool(tool.get());
        row.setToolSlug(tool.get().getSlug());
        row.setUser(user.orElse(null));
        row.setGuestKey(guestKey);
        row.setClientIp(clip(clientIp));
        row.setSource(sourceOf(request.getSource()));
        row.setOpenId(request.getOpenId());
        row.setOccurredAt(LocalDateTime.now());
        // Staff openings are test rows: kept for the admin, never counted publicly.
        row.setTestRecord(staff);

        // Staff rows do not move the tool's own use counter; real openings do.
        try {
            writer.store(row, !staff);
        } catch (DataIntegrityViolationException e) {
            // Two retries raced; the other one won.
            return DUPLICATE;
        }
        return RECORDED;
    }

    private static String clip(String ip) {
        return ip == null || ip.length() <= IP_LENGTH ? ip : ip.substring(0, IP_LENGTH);
    }

    private static UsageSource sourceOf(UsageSource hint) {
        return hint == null || hint == UsageSource.MANUAL ? UsageSource.DIRECT : hint;
    }
}
