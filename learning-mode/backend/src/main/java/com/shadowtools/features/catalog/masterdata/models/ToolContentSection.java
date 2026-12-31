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

/** Persistent localized guide section for a tool. */
@Entity
@Table(
        name = "tool_content_sections",
        uniqueConstraints = {
            @UniqueConstraint(
                    name = "uk_tool_section_key",
                    columnNames = {"tool_id", "section_key"})
        })
@Getter
@Setter
@NoArgsConstructor
public class ToolContentSection extends BaseUUIDEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tool_id", nullable = false)
    private ToolDefinition tool;

    @Column(name = "section_key", nullable = false, length = 80)
    private String sectionKey;

    @Column(name = "section_type", nullable = false, length = 40)
    private String sectionType = "HTML";

    @Column(name = "title_en", length = 200)
    private String titleEn;

    @Column(name = "title_kh", length = 200)
    private String titleKh;

    @Column(name = "body_html_en", columnDefinition = "TEXT")
    private String bodyHtmlEn;

    @Column(name = "body_html_kh", columnDefinition = "TEXT")
    private String bodyHtmlKh;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Column(name = "visible", nullable = false)
    private Boolean visible = true;
}
