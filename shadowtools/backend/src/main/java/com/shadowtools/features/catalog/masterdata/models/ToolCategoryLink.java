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

/** Shows a tool in a node other than its primary placement, without duplicating the tool. */
@Entity
@Table(
        name = "tool_category_links",
        uniqueConstraints =
                @UniqueConstraint(
                        name = "uk_tool_category_link",
                        columnNames = {"tool_id", "category_id"}))
@Getter
@Setter
@NoArgsConstructor
public class ToolCategoryLink extends BaseUUIDEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tool_id", nullable = false)
    private ToolDefinition tool;

    /** The node (category, subcategory or group) the tool is linked into. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private ToolCategory category;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;
}
