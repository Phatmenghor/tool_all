package com.shadowtools.features.account.models;

import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(name = "favorite_tools", uniqueConstraints = @UniqueConstraint(name = "uk_fav_user_tool", columnNames = {"user_id", "tool_id"}))
@Getter @Setter @NoArgsConstructor
public class FavoriteTool extends BaseUUIDEntity {
    @Column(name = "user_id", nullable = false) private UUID userId;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "tool_id", nullable = false) private ToolDefinition tool;
}
