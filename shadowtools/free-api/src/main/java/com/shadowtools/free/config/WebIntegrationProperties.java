package com.shadowtools.free.config;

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

    /** Fixed start of media links in answers; blank follows the address each request was called on. */
    @NotNull String publicUrl;

    @Override
    public String toString() {
        return "WebIntegrationProperties[]";
    }
}
