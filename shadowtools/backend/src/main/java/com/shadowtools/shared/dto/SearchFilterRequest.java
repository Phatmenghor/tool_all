package com.shadowtools.shared.dto;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Search, sorting and paging of an admin list that has no filters of its own. */
@EqualsAndHashCode(callSuper = true)
@Data
public class SearchFilterRequest extends BaseFilterRequest {}
