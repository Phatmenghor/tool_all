package com.shadowtools.features.audit.dto.filter;

import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

@EqualsAndHashCode(callSuper = true)
@Data
public class AuditLogFilterRequest extends BaseFilterRequest {
    private String action;
    private String entityType;
}
