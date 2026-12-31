package com.shadowtools.features.catalog.masterdata.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** An old top-level category slug and the node path that replaced it (website redirects). */
@Entity
@Table(
        name = "category_slug_redirects",
        uniqueConstraints = @UniqueConstraint(name = "uk_category_redirect_old", columnNames = "old_slug"))
@Getter
@Setter
@NoArgsConstructor
public class CategorySlugRedirect extends BaseUUIDEntity {

    @Column(name = "old_slug", nullable = false, length = 80)
    private String oldSlug;

    @Column(name = "new_path", nullable = false, length = 200)
    private String newPath;
}
