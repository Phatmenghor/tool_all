package com.movie.features.masterdata.dto.filter;

import com.movie.shared.dto.PageFilter;

import jakarta.validation.constraints.Positive;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Search, paging and association filters for the admin movie list. */
@Data
@EqualsAndHashCode(callSuper = true)
public class MovieFilter extends PageFilter {
    @Positive private Long categoryId;
    @Positive private Long movieTypeId;
    @Positive private Long groupId;
}
