package com.shadowtools.features.catalog.models;

import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.enums.catalog.ToolTier;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "tool_definitions", uniqueConstraints = {
        @UniqueConstraint(name = "uk_tool_code", columnNames = "code"),
        @UniqueConstraint(name = "uk_tool_cat_slug", columnNames = {"category_id", "slug"})},
        indexes = @Index(name = "idx_tool_status", columnList = "status, active"))
@Getter @Setter @NoArgsConstructor
public class ToolDefinition extends BaseUUIDEntity {

    @Column(name = "code", nullable = false, length = 40) private String code;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "category_id", nullable = false) private ToolCategory category;
    @Column(name = "name", nullable = false, length = 160) private String name;
    @Column(name = "slug", nullable = false, length = 100) private String slug;
    @Column(name = "short_description", length = 500) private String shortDescription;
    @Column(name = "strategy", nullable = false, length = 30) private String strategy;
    @Column(name = "engine", length = 200) private String engine;
    @Enumerated(EnumType.STRING) @Column(name = "tier", nullable = false, length = 20) private ToolTier tier = ToolTier.FREE;
    @Column(name = "premium", nullable = false) private Boolean premium = false;
    @Enumerated(EnumType.STRING) @Column(name = "status", nullable = false, length = 20) private ToolStatus status = ToolStatus.PLANNED;
    @Column(name = "active", nullable = false) private Boolean active = true;
    @Column(name = "featured", nullable = false) private Boolean featured = false;
    @Column(name = "sort_order", nullable = false) private Integer sortOrder = 0;
    @Column(name = "version_label", nullable = false, length = 20) private String versionLabel = "1.0.0";
    @Column(name = "limitations", length = 1000) private String limitations;
    @Column(name = "seo_title", length = 255) private String seoTitle;
    @Column(name = "seo_description", length = 400) private String seoDescription;
    @Column(name = "keywords", length = 500) private String keywords;
    /** Full registry entry (options schema, file rules, how-to, FAQ) as JSON; the single source for the tool UI. */
    @Column(name = "definition_json", columnDefinition = "TEXT") private String definitionJson;
    @Column(name = "related_slugs", length = 400) private String relatedSlugs;
    @Column(name = "use_count", nullable = false) private Long useCount = 0L;
}
