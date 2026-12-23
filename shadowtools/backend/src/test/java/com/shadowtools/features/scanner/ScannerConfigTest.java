package com.shadowtools.features.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.features.scanner.config.ScannerConfig;
import com.shadowtools.features.scanner.config.ScannerProperties;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.util.List;

class ScannerConfigTest {

    @Test
    void testExemptionListIsEmptyByDefault() {
        assertThat(new ScannerProperties().getTestAllowedHosts()).isEmpty();
    }

    @Test
    void productionRefusesToStartWithTestExemptions() {
        ScannerProperties props = new ScannerProperties();
        props.setTestAllowedHosts(List.of("scan.test"));
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");
        assertThatThrownBy(() -> new ScannerConfig(props, prod).failFastOnUnsafeSwitch())
                .isInstanceOf(IllegalStateException.class);
        MockEnvironment test = new MockEnvironment();
        test.setActiveProfiles("test");
        new ScannerConfig(props, test).failFastOnUnsafeSwitch();
        new ScannerConfig(new ScannerProperties(), prod).failFastOnUnsafeSwitch();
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
