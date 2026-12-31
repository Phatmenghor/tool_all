package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.features.catalog.scanner.config.ScannerConfig;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.util.List;

class ScannerConfigTest {

    @Test
    void testExemptionListIsEmptyByDefault() {
        assertThat(new ScannerProperties().getTestAllowedHosts()).isEmpty();
    }

    @Test
    void onlyIsolatedTestProfileAllowsExemptions() {
        ScannerProperties props = new ScannerProperties();
        props.setTestAllowedHosts(List.of("scan.test"));
        for (String[] profiles : List.of(new String[] {}, new String[] {"prod"},
                new String[] {"dev"}, new String[] {"local"}, new String[] {"test", "prod"})) {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles(profiles);
            assertThatThrownBy(() -> new ScannerConfig(props, env).failFastOnUnsafeSwitch())
                    .isInstanceOf(IllegalStateException.class);
            new ScannerConfig(new ScannerProperties(), env).failFastOnUnsafeSwitch();
        }
        MockEnvironment test = new MockEnvironment();
        test.setActiveProfiles("test");
        new ScannerConfig(props, test).failFastOnUnsafeSwitch();
    }

    @Test
    void productionProfileFilesDoNotSetTheExemption() throws Exception {
        for (String file : new String[] {"application.yaml", "application-prod.yaml", "application-dev.yaml", "application-local.yaml"}) {
            try (var in = getClass().getClassLoader().getResourceAsStream(file)) {
                if (in == null) continue;
                assertThat(new String(in.readAllBytes())).as(file).doesNotContain("test-allowed-hosts");
            }
        }
    }
}
