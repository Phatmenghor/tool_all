package com.shadowtools.config.init;

import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.common.Status;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Creates the first ADMIN account from configuration when none exists. Never overwrites an existing user. */
@Component
@Order(1)
@RequiredArgsConstructor
@Slf4j
public class AdminInitializer implements ApplicationRunner {

    private final AppProperties props;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final com.shadowtools.features.auth.repository.RoleRepository roleRepository;
    private final com.shadowtools.features.subscription.service.PlanLimitService planLimitService;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        AppProperties.Init init = props.getInit();
        if (!init.isCreateAdmin()) return;
        if (userRepository.existsByEmailIgnoreCase(init.getAdminEmail())) return;
        User admin = new User();
        admin.setEmail(init.getAdminEmail().toLowerCase());
        admin.setDisplayName("Administrator");
        admin.setPassword(passwordEncoder.encode(init.getAdminPassword()));
        // the seeded system role with admin access
        admin.setRole(roleRepository.findByCodeIgnoreCaseAndIsDeletedFalse("ADMIN").orElseThrow().getCode());
        admin.setPlan(planLimitService.defaultPlanCode());
        admin.setStatus(Status.ACTIVE);
        userRepository.save(admin);
        log.info("Created initial admin account: {}", init.getAdminEmail());
    }
}
