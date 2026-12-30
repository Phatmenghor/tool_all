package com.shadowtools.free.features.sandbox.specification;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import com.shadowtools.free.shared.enums.ResourceConstraint;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import lombok.Getter;

/** Defines resource fields, relationships, and write constraints. */
@Getter
public class ResourceSchema {
    private final ResourceConstraint[] constraints;
    private final int protectedIdsThrough;
    private final String path;
    private final Map<String, Class<?>> fieldTypes = new LinkedHashMap<>();
    private final Set<String> fields = new LinkedHashSet<>();
    private final Map<String, String> relations = new LinkedHashMap<>();

    public ResourceSchema(Class<? extends BaseEntity> model) {
        protectedIdsThrough = model.getAnnotation(Resource.class).protectedIdsThrough();
        constraints = model.getAnnotation(Resource.class).constraints();
        path = model.getAnnotation(Resource.class).value();
        for (Class<?> type = model; type != Object.class; type = type.getSuperclass()) {
            for (var field : type.getDeclaredFields()) {
                fieldTypes.put(field.getName(), field.getType());
                fields.add(field.getName());
                var relation = field.getAnnotation(Relation.class);
                if (relation != null) relations.put(field.getName(), relation.value());
            }
        }
    }
}
