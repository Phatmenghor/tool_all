package com.shadowtools.features.catalog.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Persistent localized question and answer for a tool. */
@Entity
@Table(
        name = "tool_faqs",
        indexes = {@Index(name = "idx_tool_faqs_tool", columnList = "tool_id, sort_order")})
@Getter
@Setter
@NoArgsConstructor
public class ToolFaq extends BaseUUIDEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tool_id", nullable = false)
    private ToolDefinition tool;

    @Column(name = "question_en", nullable = false, length = 300)
    private String questionEn;

    @Column(name = "question_kh", length = 300)
    private String questionKh;

    @Column(name = "answer_html_en", nullable = false, columnDefinition = "TEXT")
    private String answerHtmlEn;

    @Column(name = "answer_html_kh", columnDefinition = "TEXT")
    private String answerHtmlKh;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder = 0;

    @Column(name = "active", nullable = false)
    private Boolean active = true;
}
