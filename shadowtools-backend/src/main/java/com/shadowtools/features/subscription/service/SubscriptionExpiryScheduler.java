package com.shadowtools.features.subscription.service;

import com.shadowtools.enums.billing.SubscriptionStatus;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.subscription.repository.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/** Downgrades users whose paid period has ended. */
@Component
@RequiredArgsConstructor
@Slf4j
public class SubscriptionExpiryScheduler {
    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;
    private final PlanLimitService planLimitService;

    @Scheduled(fixedDelayString = "PT10M", initialDelayString = "PT1M")
    @Transactional
    public void run() {
        subscriptionRepository.findAll().stream()
                .filter(s -> s.getStatus() == SubscriptionStatus.ACTIVE && s.getPeriodEnd() != null && s.getPeriodEnd().isBefore(LocalDateTime.now()))
                .forEach(s -> {
                    s.setStatus(SubscriptionStatus.EXPIRED);
                    subscriptionRepository.save(s);
                    userRepository.findByIdAndIsDeletedFalse(s.getUserId()).ifPresent(u -> { u.setPlan(planLimitService.defaultPlanCode()); userRepository.save(u); });
                    log.info("Subscription {} expired; user moved to the default plan", s.getId());
                });
    }
}
