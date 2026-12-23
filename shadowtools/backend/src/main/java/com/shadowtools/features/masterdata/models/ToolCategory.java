package com.shadowtools.features.masterdata.models;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Persistent category metadata and hierarchy: level 0 category, level 1 subcategory, level 2
 * group.
 */
@Entity
@Table(
        name = "tool_categories",
        uniqueConstraints = {
            @UniqueConstraint(name = "uk_tool_categories_code", columnNames = "code"),
            @UniqueConstraint(name = "uk_tool_categories_slug", columnNames = "slug")
        })
@Getter
@Setter
@NoArgsConstructor
public class ToolCategory extends BaseUUIDEntity {

    /** Stable id from the category registry, e.g. cat_pdf. */
    @Column(name = "code", nullable = false, length = 40)
    private String code;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "slug", nullable = false, length = 80)
    private String slug;

    @Column(name = "icon", length = 40)
    private String icon;

    @Column(name = "description", length = 1000)
    private String description;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private CategoryStatus status = CategoryStatus.PLANNED;

    @Column(name = "seo_title", length = 255)
    private String seoTitle;

    @Column(name = "seo_description", length = 400)
    private String seoDescription;

    @Column(name = "intro_content", length = 4000)
    private String introContent;

    @Column(name = "planned_tools", nullable = false)
    private Integer plannedTools = 0;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private ToolCategory parent;

    @Column(name = "level", nullable = false)
    private Integer level = 0;

    @Column(name = "featured", nullable = false)
    private Boolean featured = false;
}
