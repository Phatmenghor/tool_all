package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for tool listings. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ToolFilterRequest extends BaseFilterRequest {

    /** Slug of a category node: tools in its subtree, primary or linked. */
    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String categorySlug;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String subcategorySlug;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String groupSlug;

    private Boolean featured;

    private Boolean popular;

    private ToolStatus status;

    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
    private String strategy;

    /** Public endpoints ignore this and only show active tools. */
    private Boolean active;

    private Boolean usableOnly;
}
