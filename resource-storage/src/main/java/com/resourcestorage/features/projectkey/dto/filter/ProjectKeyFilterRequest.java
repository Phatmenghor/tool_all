package com.resourcestorage.features.projectkey.dto.filter;

import com.resourcestorage.shared.pagination.BasePaginationFilterRequest;

import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

@Data
@SuperBuilder
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class ProjectKeyFilterRequest extends BasePaginationFilterRequest {}
