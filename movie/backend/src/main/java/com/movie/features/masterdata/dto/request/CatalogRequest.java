package com.movie.features.masterdata.dto.request;

import com.movie.shared.enums.EntityStatus;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Data;

/** Fields shared by the category, movie type and movie group create/update bodies. */
@Data
public class CatalogRequest {
    @NotBlank
    @Size(max = 120)
    private String name;

    @Size(max = 120)
    private String name_km;

    @Size(max = 500)
    private String description;

    private Integer sort_order;

    private EntityStatus status;
}
