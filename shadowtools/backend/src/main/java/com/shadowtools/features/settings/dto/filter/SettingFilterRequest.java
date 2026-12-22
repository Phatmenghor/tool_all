package com.shadowtools.features.settings.dto.filter;

import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for site settings. */
@EqualsAndHashCode(callSuper = true)
@Data
public class SettingFilterRequest extends BaseFilterRequest {}
