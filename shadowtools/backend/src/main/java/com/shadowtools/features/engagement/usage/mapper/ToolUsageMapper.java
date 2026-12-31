package com.shadowtools.features.engagement.usage.mapper;

import com.shadowtools.features.engagement.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.features.engagement.usage.models.ToolUsageLog;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;

import java.util.List;

/** Turns usage rows into admin responses. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface ToolUsageMapper {

    int GUEST_KEY_PREFIX = 10;

    @Mapping(target = "toolId", source = "tool.id")
    @Mapping(target = "toolName", source = "tool.name")
    @Mapping(target = "categorySlug", source = "tool.category.slug")
    @Mapping(target = "userId", source = "user.id")
    @Mapping(target = "userEmail", source = "user.email")
    @Mapping(target = "userName", source = "user.fullName")
    @Mapping(target = "guest", expression = "java(log.getUser() == null)")
    @Mapping(target = "guestKey", source = "guestKey", qualifiedByName = "shortKey")
    @Mapping(target = "test", expression = "java(Boolean.TRUE.equals(log.getTestRecord()))")
    ToolUsageLogResponse toResponse(ToolUsageLog log);

    List<ToolUsageLogResponse> toResponses(List<ToolUsageLog> logs);

    @Named("shortKey")
    default String shortKey(String key) {
        if (key == null) return null;
        return key.length() <= GUEST_KEY_PREFIX ? key : key.substring(0, GUEST_KEY_PREFIX);
    }
}
