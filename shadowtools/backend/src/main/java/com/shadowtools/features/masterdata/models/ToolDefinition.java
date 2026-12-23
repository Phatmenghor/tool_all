package com.shadowtools.features.masterdata.models;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Persistent tool metadata, visibility and processing configuration. */
@Entity
@Table(
        name = "tool_definitions",
        uniqueConstraints = {
            @UniqueConstraint(name = "uk_tool_code", columnNames = "code"),
            @UniqueConstraint(name = "uk_tool_slug", columnNames = "slug"),
            @UniqueConstraint(
                    name = "uk_tool_cat_slug",
                    columnNames = {"category_id", "slug"})
        },
        indexes = @Index(name = "idx_tool_status", columnList = "status, active"))
@Getter
@Setter
@NoArgsConstructor
public class ToolDefinition extends BaseUUIDEntity {

    @Column(name = "code", nullable = false, length = 40)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private ToolCategory category;

    /** Primary subcategory (level 1). Required: every tool lives in exactly one. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subcategory_id", nullable = false)
    private ToolCategory subcategory;

    /** Optional group (level 2) of the subcategory. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id")
    private ToolCategory group;

    @Column(name = "name", nullable = false, length = 160)
    private String name;

    @Column(name = "slug", nullable = false, length = 100)
    private String slug;

    @Column(name = "short_description", length = 500)
    private String shortDescription;

    @Column(name = "strategy", nullable = false, length = 30)
    private String strategy;

    @Column(name = "engine", length = 200)
    private String engine;

    @Column(name = "engine_code", length = 80)
    private String engineCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private ToolStatus status = ToolStatus.PLANNED;

    @Column(name = "active", nullable = false)
    private Boolean active = true;

    @Column(name = "enabled", nullable = false)
    private Boolean enabled = true;

    @Column(name = "published", nullable = false)
    private Boolean published = false;

    @Column(name = "archived", nullable = false)
    private Boolean archived = false;

    @Column(name = "icon", length = 60)
    private String icon;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "merged_into_id")
    private ToolDefinition mergedInto;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "preset_of_id")
    private ToolDefinition presetOf;

    @Column(name = "preset_options_json", columnDefinition = "TEXT")
    private String presetOptionsJson;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Column(name = "version_label", nullable = false, length = 20)
    private String versionLabel = "1.0.0";

    @Column(name = "limitations", length = 1000)
    private String limitations;

    @Column(name = "seo_title", length = 255)
    private String seoTitle;

    @Column(name = "seo_description", length = 400)
    private String seoDescription;

    @Column(name = "keywords", length = 500)
    private String keywords;

    /**
     * Full registry entry (options schema, file rules, how-to, FAQ) as JSON; the single source for
     * the tool UI.
     */
    @Column(name = "definition_json", columnDefinition = "TEXT")
    private String definitionJson;

    @Column(name = "related_slugs", length = 400)
    private String relatedSlugs;

    @Column(name = "featured", nullable = false)
    private Boolean featured = false;

    @Column(name = "popular_flag", nullable = false)
    private Boolean popularFlag = false;

    @Column(name = "new_flag", nullable = false)
    private Boolean newFlag = false;

    @Column(name = "use_count", nullable = false)
    private Long useCount = 0L;
}
