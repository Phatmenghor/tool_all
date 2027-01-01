package com.shadowtools.free.features.auth.dto.filter;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Filters of GET /api-keys and GET /api-keys/all (paging, sort and fields are read by the shared list helper). */
@Data
public class ApiKeyFilterRequest {

    /** Matches the name or description, ignoring case. */
    @Size(max = 100, message = "search must be at most 100 characters")
    private String search;

    @Pattern(regexp = "ACTIVE|DISABLED|EXPIRING_SOON|EXPIRED|REVOKED", message = "status is not a known key status")
    private String status;

    /** An empty status in the URL means any status. */
    public void setStatus(String status) {
        this.status = status == null || status.isBlank() ? null : status;
    }
}
