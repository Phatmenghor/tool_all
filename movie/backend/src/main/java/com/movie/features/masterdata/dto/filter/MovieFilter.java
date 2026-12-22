package com.movie.features.masterdata.dto.filter;

import com.movie.shared.dto.PageFilter;

import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.UUID;

/** Search, paging and association filters for the admin movie list. */
@Data
@EqualsAndHashCode(callSuper = true)
public class MovieFilter extends PageFilter {
    private UUID categoryId;
    private UUID movieTypeId;
    private UUID groupId;
}
