package com.shadowtools.config.init;

import com.shadowtools.config.AppProperties;
import com.shadowtools.enums.common.Status;
import com.shadowtools.enums.user.Role;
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
        admin.setRole(Role.ADMIN);
        admin.setStatus(Status.ACTIVE);
        userRepository.save(admin);
        log.info("Created initial admin account: {}", init.getAdminEmail());
    }
}
