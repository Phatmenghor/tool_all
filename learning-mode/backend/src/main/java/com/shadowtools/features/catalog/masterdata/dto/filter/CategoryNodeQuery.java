package com.shadowtools.features.catalog.masterdata.dto.filter;

import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Body of POST /public/categories/node: a slug path plus the tool list filters. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CategoryNodeQuery extends BaseFilterRequest {

    @NotEmpty
    @Size(max = 3)
    private List<@Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Invalid slug") @Size(max = 80) String> path;

    private Boolean featured;

    private Boolean popular;

    @Size(max = 40)
    @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
    private String strategy;
}
