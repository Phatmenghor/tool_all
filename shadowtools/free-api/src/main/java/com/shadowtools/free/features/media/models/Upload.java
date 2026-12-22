package com.shadowtools.free.features.media.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** An image a key holder uploaded. New files live in Resource Storage (only the url is kept); old rows keep their bytes. */
@Entity
@Table(name = "uploads")
@IdClass(UploadId.class)
@Getter
@Setter
@NoArgsConstructor
public class Upload {

    @Id
    @Column(name = "box_id")
    private long boxId;

    @Id
    @Column(name = "id")
    private long id;

    @Column(name = "content_type", nullable = false)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    @Column(name = "media_url")
    private String mediaUrl;

    @Column(name = "content")
    private byte[] content;
}
