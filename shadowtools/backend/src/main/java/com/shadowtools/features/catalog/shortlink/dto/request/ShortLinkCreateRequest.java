package com.shadowtools.features.catalog.shortlink.dto.request;

import com.shadowtools.shared.validation.BcryptPassword;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

/** Create one link ({@code url}) or up to 25 ({@code urls}); exactly one of the two. */
@Data
public class ShortLinkCreateRequest {

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Size(max = 2048, message = "URL is too long")
    private String url;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Size(max = 25, message = "At most 25 URLs per request")
    private List<@Size(max = 2048, message = "URL is too long") String> urls;

    /** Custom code, single URL only. 3-32 of a-z 0-9 _ - (checked in the service). */
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Size(max = 64, message = "Alias is too long")
    private String alias;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Min(value = 1, message = "Expiry must be at least 1 minute")
    @Max(value = 525_600, message = "Expiry cannot exceed 365 days")
    private Integer expiresInMinutes;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Size(min = 4, max = 128, message = "Password must be 4 to 128 characters")
    @BcryptPassword
    private String password;
}
