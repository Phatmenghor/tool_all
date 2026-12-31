package com.shadowtools.features.catalog.masterdata.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Localized listing and search metadata for a tool. */
@Entity
@Table(
        name = "tool_translations",
        uniqueConstraints = {
            @UniqueConstraint(
                    name = "uk_tool_trans_locale",
                    columnNames = {"tool_id", "locale"})
        })
@Getter
@Setter
@NoArgsConstructor
public class ToolTranslation extends BaseUUIDEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tool_id", nullable = false)
    private ToolDefinition tool;

    @Column(name = "locale", nullable = false, length = 10)
    private String locale;

    @Column(name = "name", length = 160)
    private String name;

    @Column(name = "short_description", length = 500)
    private String shortDescription;

    @Column(name = "description", length = 2000)
    private String description;

    @Column(name = "seo_title", length = 255)
    private String seoTitle;

    @Column(name = "seo_description", length = 400)
    private String seoDescription;

    @Column(name = "keywords", length = 500)
    private String keywords;

    @Column(name = "limitations", length = 1000)
    private String limitations;

    @Column(name = "needs_review", nullable = false)
    private Boolean needsReview = false;
}
