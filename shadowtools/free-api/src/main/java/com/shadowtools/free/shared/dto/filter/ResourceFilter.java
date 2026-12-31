package com.shadowtools.free.shared.dto.filter;

import java.util.HashSet;
import java.util.Set;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Holds pagination, sorting, and field selection for resource lists. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ResourceFilter {
    @Builder.Default private int page = 1;
    @Builder.Default private int size = 10;
    @Builder.Default private String sort = "id";
    @Builder.Default private String order = "asc";
    @Builder.Default private Set<String> fields = new HashSet<>();
}
