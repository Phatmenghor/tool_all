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
@AllArgsConstructor(onConstructor_ = @ConstructorProperties({"bridge", "publicUrl"}))
public class WebIntegrationProperties {
    @NotNull String bridge;

    /** Base URL clients use to reach this API; media links in answers start with it. */
    @NotBlank String publicUrl;

    @Override
    public String toString() {
        return "WebIntegrationProperties[]";
    }
}
