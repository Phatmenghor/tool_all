package com.shadowtools.features.content.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "faqs", uniqueConstraints = @UniqueConstraint(name = "uk_faq_page_question", columnNames = {"page_key", "question"}))
@Getter @Setter @NoArgsConstructor
public class FaqItem extends BaseUUIDEntity {
    @Column(name = "page_key", nullable = false, length = 40) private String pageKey;
    @Column(name = "question", nullable = false, length = 500) private String question;
    @Column(name = "answer", nullable = false, columnDefinition = "TEXT") private String answer;
    @Column(name = "sort_order", nullable = false) private int sortOrder;
    @Column(name = "active", nullable = false) private boolean active = true;
}
