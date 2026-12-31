package com.shadowtools.config.init;

import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.Status;
import com.shadowtools.features.identity.auth.models.User;
import com.shadowtools.features.identity.auth.repository.RoleRepository;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * Creates the first ADMIN account from configuration when none exists. Never overwrites an existing
 * user.
 */
@Component
@Order(1)
@RequiredArgsConstructor
@Slf4j
public class AdminInitializer implements ApplicationRunner {

    private final AppProperties props;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RoleRepository roleRepository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        AppProperties.Init init = props.getInit();
        if (!init.getCreateAdmin()) return;
        if (userRepository.existsByEmailIgnoreCase(User.normalizeEmail(init.getAdminEmail()))) return;
        if (!StringUtils.hasText(init.getAdminPassword())) {
            log.warn("Initial admin creation skipped because APP_ADMIN_PASSWORD is blank");
            return;
        }
        User admin = new User();
        admin.setEmail(init.getAdminEmail());
        admin.setFullName("Administrator");
        admin.setPassword(passwordEncoder.encode(init.getAdminPassword()));
        // the seeded system role with admin access
        admin.setRole(
                roleRepository
                        .findByCodeIgnoreCaseAndIsDeletedFalse("ADMIN")
                        .orElseThrow()
                        .getCode());
        admin.setStatus(Status.ACTIVE);
        userRepository.save(admin);
        log.info("Created initial admin account: {}", init.getAdminEmail());
    }
}
