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

import java.util.UUID;

/** Association between an account and a saved tool. */
@Entity
@Table(
        name = "favorite_tools",
        uniqueConstraints =
                @UniqueConstraint(
                        name = "uk_fav_user_tool",
                        columnNames = {"user_id", "tool_id"}))
@Getter
@Setter
@NoArgsConstructor
public class FavoriteTool extends BaseUUIDEntity {
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tool_id", nullable = false)
    private ToolDefinition tool;
}
