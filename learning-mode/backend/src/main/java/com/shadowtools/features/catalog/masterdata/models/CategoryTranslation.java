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

/** Localized listing and search metadata for a category. */
@Entity
@Table(
        name = "category_translations",
        uniqueConstraints = {
            @UniqueConstraint(
                    name = "uk_cat_trans_locale",
                    columnNames = {"category_id", "locale"})
        })
@Getter
@Setter
@NoArgsConstructor
public class CategoryTranslation extends BaseUUIDEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private ToolCategory category;

    @Column(name = "locale", nullable = false, length = 10)
    private String locale;

    @Column(name = "name", length = 120)
    private String name;

    @Column(name = "description", length = 1000)
    private String description;

    @Column(name = "seo_title", length = 255)
    private String seoTitle;

    @Column(name = "seo_description", length = 400)
    private String seoDescription;

    @Column(name = "intro_content", length = 4000)
    private String introContent;

    @Column(name = "needs_review", nullable = false)
    private Boolean needsReview = false;
}
