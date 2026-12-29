package com.shadowtools.features.testing.dto.filter;

import com.shadowtools.enums.OverallStatus;
import com.shadowtools.enums.TestStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters, sorting and paging of the testing listing, statistics and export. */
@Data
@EqualsAndHashCode(callSuper = true)
public class TestFilterRequest extends BaseFilterRequest {

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String categorySlug;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String subcategorySlug;

    private ToolStatus toolStatus;

    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
    private String strategy;

    private TestStatus automatedStatus;
    private TestStatus manualStatus;
    private OverallStatus overallStatus;
    private Boolean retestRequired;

    @Size(max = 255)
    private String testedBy;

    /** A date (yyyy-MM-dd) or an ISO instant. */
    @Size(max = 40)
    private String testedFrom;

    @Size(max = 40)
    private String testedTo;

    @Size(max = 30)
    private String issueType;

    @Size(max = 10)
    private String severity;

    private Boolean hasRemarks;
    private Boolean hasUnresolved;

    @Size(max = 40)
    @Pattern(regexp = "^[A-Z_]*$", message = "Invalid quick filter")
    private String quickFilter;

    /** Export only: restrict to these tools. */
    @Size(max = 10000)
    private List<UUID> toolIds;
}
