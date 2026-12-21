package com.movie.shared.dto;

import com.fasterxml.jackson.annotation.JsonAlias;

import jakarta.validation.constraints.Pattern;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** A list request whose creation-date sort direction can be selected by the caller. */
@Data
@EqualsAndHashCode(callSuper = true)
public abstract class PageFilter extends PageCriteria {
    /** Direction of the only supported order, {@code createdAt}. */
    @Pattern(regexp = "^(?i)(ASC|DESC)?$", message = "Sort direction must be ASC or DESC")
    @JsonAlias("sortOrder")
    private String sortDirection = "DESC";
}
