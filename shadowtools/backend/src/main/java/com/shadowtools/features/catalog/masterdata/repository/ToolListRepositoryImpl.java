package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.masterdata.models.ToolCategory;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.From;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Selection;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.query.QueryUtils;
import org.springframework.data.support.PageableExecutionUtils;

@RequiredArgsConstructor
class ToolListRepositoryImpl implements ToolListRepository {

    private static final List<String> TOOL_FIELDS =
            List.of(
                    "id", "code", "name", "slug", "shortDescription", "strategy", "engineCode",
                    "status", "active", "enabled", "published", "archived", "featured",
                    "popularFlag", "newFlag", "sortOrder", "createdAt", "updatedAt", "createdBy",
                    "updatedBy", "isDeleted");
    private static final List<String> CATEGORY_FIELDS =
            List.of("id", "slug", "name", "icon", "status");
    private static final List<String> PRESET_FIELDS =
            List.of("id", "slug", "strategy", "engineCode");

    private final EntityManager entityManager;

    @Override
    public Page<ToolDefinition> findListPage(
            Specification<ToolDefinition> spec, Pageable pageable) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Tuple> query = cb.createTupleQuery();
        Root<ToolDefinition> tool = query.from(ToolDefinition.class);
        List<Selection<?>> columns = new ArrayList<>();
        select(columns, tool, "", TOOL_FIELDS);
        // Joined before sorting, so a sort on a related column reuses these joins.
        Join<ToolDefinition, ToolCategory> category = tool.join("category");
        Join<ToolDefinition, ToolCategory> subcategory = tool.join("subcategory");
        Join<ToolDefinition, ToolDefinition> preset = tool.join("presetOf", JoinType.LEFT);
        select(columns, category, "category.", CATEGORY_FIELDS);
        select(columns, subcategory, "subcategory.", CATEGORY_FIELDS);
        select(columns, preset, "preset.", PRESET_FIELDS);
        query.multiselect(columns);
        Predicate where = spec.toPredicate(tool, query, cb);
        if (where != null) query.where(where);
        query.orderBy(QueryUtils.toOrders(pageable.getSort(), tool, cb));

        List<ToolDefinition> rows =
                entityManager
                        .createQuery(query)
                        .setFirstResult(Math.toIntExact(pageable.getOffset()))
                        .setMaxResults(pageable.getPageSize())
                        .getResultList()
                        .stream()
                        .map(ToolListRepositoryImpl::toTool)
                        .toList();
        return PageableExecutionUtils.getPage(rows, pageable, () -> count(spec));
    }

    private long count(Specification<ToolDefinition> spec) {
        CriteriaBuilder cb = entityManager.getCriteriaBuilder();
        CriteriaQuery<Long> query = cb.createQuery(Long.class);
        Root<ToolDefinition> tool = query.from(ToolDefinition.class);
        query.select(cb.count(tool));
        Predicate where = spec.toPredicate(tool, query, cb);
        if (where != null) query.where(where);
        return entityManager.createQuery(query).getSingleResult();
    }

    private static void select(
            List<Selection<?>> out, From<?, ?> from, String prefix, List<String> fields) {
        for (String field : fields) out.add(from.get(field).alias(prefix + field));
    }

    private static ToolDefinition toTool(Tuple row) {
        ToolDefinition t = new ToolDefinition();
        t.setId(row.get("id", UUID.class));
        t.setCode(row.get("code", String.class));
        t.setName(row.get("name", String.class));
        t.setSlug(row.get("slug", String.class));
        t.setShortDescription(row.get("shortDescription", String.class));
        t.setStrategy(row.get("strategy", String.class));
        t.setEngineCode(row.get("engineCode", String.class));
        t.setStatus(row.get("status", ToolStatus.class));
        t.setActive(row.get("active", Boolean.class));
        t.setEnabled(row.get("enabled", Boolean.class));
        t.setPublished(row.get("published", Boolean.class));
        t.setArchived(row.get("archived", Boolean.class));
        t.setFeatured(row.get("featured", Boolean.class));
        t.setPopularFlag(row.get("popularFlag", Boolean.class));
        t.setNewFlag(row.get("newFlag", Boolean.class));
        t.setSortOrder(row.get("sortOrder", Integer.class));
        t.setCreatedAt(row.get("createdAt", LocalDateTime.class));
        t.setUpdatedAt(row.get("updatedAt", LocalDateTime.class));
        t.setCreatedBy(row.get("createdBy", String.class));
        t.setUpdatedBy(row.get("updatedBy", String.class));
        t.setIsDeleted(row.get("isDeleted", Boolean.class));
        t.setCategory(toCategory(row, "category."));
        t.setSubcategory(toCategory(row, "subcategory."));
        UUID presetId = row.get("preset.id", UUID.class);
        if (presetId != null) {
            ToolDefinition preset = new ToolDefinition();
            preset.setId(presetId);
            preset.setSlug(row.get("preset.slug", String.class));
            preset.setStrategy(row.get("preset.strategy", String.class));
            preset.setEngineCode(row.get("preset.engineCode", String.class));
            t.setPresetOf(preset);
        }
        return t;
    }

    private static ToolCategory toCategory(Tuple row, String prefix) {
        ToolCategory c = new ToolCategory();
        c.setId(row.get(prefix + "id", UUID.class));
        c.setSlug(row.get(prefix + "slug", String.class));
        c.setName(row.get(prefix + "name", String.class));
        c.setIcon(row.get(prefix + "icon", String.class));
        c.setStatus(row.get(prefix + "status", CategoryStatus.class));
        return c;
    }
}
