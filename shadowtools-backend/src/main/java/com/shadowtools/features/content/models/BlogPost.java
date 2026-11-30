package com.shadowtools.features.content.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "blog_posts", uniqueConstraints = @UniqueConstraint(name = "uk_blog_slug", columnNames = "slug"))
@Getter @Setter @NoArgsConstructor
public class BlogPost extends BaseUUIDEntity {
    @Column(name = "slug", nullable = false, length = 160) private String slug;
    @Column(name = "title", nullable = false, length = 255) private String title;
    @Column(name = "summary", length = 500) private String summary;
    @Column(name = "body", nullable = false, columnDefinition = "TEXT") private String body;
    /** DRAFT or PUBLISHED */
    @Column(name = "status", nullable = false, length = 20) private String status = "DRAFT";
    @Column(name = "published_at") private LocalDateTime publishedAt;
    @Column(name = "seo_title", length = 255) private String seoTitle;
    @Column(name = "seo_description", length = 400) private String seoDescription;
    @Column(name = "related_tool_slugs", length = 400) private String relatedToolSlugs;
}
