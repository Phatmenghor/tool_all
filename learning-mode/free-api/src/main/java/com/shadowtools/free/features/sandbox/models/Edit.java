package com.shadowtools.free.features.sandbox.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** One change a key made to one record: the new JSON, or null when the key deleted the seed record. */
@Entity
@Table(name = "edits")
@IdClass(EditId.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Edit {

    @Id
    @Column(name = "box_id")
    private long boxId;

    @Id
    private String resource;

    @Id
    @Column(name = "record_id")
    private long recordId;

    @JdbcTypeCode(SqlTypes.LONGVARCHAR)
    private String payload;
}
