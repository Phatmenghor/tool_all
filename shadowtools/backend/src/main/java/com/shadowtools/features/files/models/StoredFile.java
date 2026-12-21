package com.shadowtools.features.files.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** An uploaded image kept in the database as base64 text in three sizes (thumb / medium / large). */
@Entity
@Table(name = "stored_files")
@Getter
@Setter
@NoArgsConstructor
public class StoredFile extends BaseUUIDEntity {

    @Column(name = "filename", nullable = false)
    private String filename;

    /** Content type shared by all three sizes (image/jpeg or image/png). */
    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    @Column(name = "width", nullable = false)
    private int width;

    @Column(name = "height", nullable = false)
    private int height;

    @JdbcTypeCode(SqlTypes.LONGVARCHAR)
    @Column(name = "thumb_base64", nullable = false, columnDefinition = "text")
    private String thumbBase64;

    @JdbcTypeCode(SqlTypes.LONGVARCHAR)
    @Column(name = "medium_base64", nullable = false, columnDefinition = "text")
    private String mediumBase64;

    @JdbcTypeCode(SqlTypes.LONGVARCHAR)
    @Column(name = "large_base64", nullable = false, columnDefinition = "text")
    private String largeBase64;
}
