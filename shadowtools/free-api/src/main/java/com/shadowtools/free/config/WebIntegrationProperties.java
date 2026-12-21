package com.shadowtools.free.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.beans.ConstructorProperties;
import lombok.AllArgsConstructor;
import lombok.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties("app.web")
@Validated
@Value
@AllArgsConstructor(onConstructor_ = @ConstructorProperties({"origin", "bridge"}))
public class WebIntegrationProperties {
    @NotBlank String origin;
    @NotNull String bridge;

    @Override
    public String toString() {
        return "WebIntegrationProperties[origin=" + origin + "]";
    }
}
