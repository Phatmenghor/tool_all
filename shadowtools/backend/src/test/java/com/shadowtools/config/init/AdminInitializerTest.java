package com.shadowtools.config.init;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import com.shadowtools.config.AppProperties;
import com.shadowtools.features.identity.auth.repository.RoleRepository;
import com.shadowtools.features.identity.auth.repository.UserRepository;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(OutputCaptureExtension.class)
class AdminInitializerTest {
    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"  \t"})
    void skipsCreationWithoutAnExplicitPassword(String password, CapturedOutput output) {
        AppProperties properties = new AppProperties();
        AppProperties.Init init = new AppProperties.Init();
        init.setCreateAdmin(true);
        init.setAdminEmail("admin@example.com");
        init.setAdminPassword(password);
        properties.setInit(init);
        UserRepository users = mock(UserRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        RoleRepository roles = mock(RoleRepository.class);

        new AdminInitializer(properties, users, encoder, roles).run(new DefaultApplicationArguments());

        verifyNoInteractions(encoder, roles);
        verify(users).existsByEmailIgnoreCase(init.getAdminEmail());
        verifyNoMoreInteractions(users);
        assertThat(output.getAll()).contains("Initial admin creation skipped");
    }
}
