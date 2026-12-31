package com.shadowtools.features.platform.settings.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Persistent site setting with a public visibility flag. */
@Entity
@Table(
        name = "site_settings",
        uniqueConstraints = @UniqueConstraint(name = "uk_setting_key", columnNames = "setting_key"))
@Getter
@Setter
@NoArgsConstructor
public class SiteSetting extends BaseUUIDEntity {
    @Column(name = "setting_key", nullable = false, length = 100)
    private String key;

    @Column(name = "setting_value", length = 2000)
    private String value;

    @Column(name = "description", length = 255)
    private String description;
}
