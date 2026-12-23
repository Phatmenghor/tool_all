package com.shadowtools.free.features.media.models;

import java.io.Serializable;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Primary key of an upload: the sandbox and the file id inside it. */
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
public class UploadId implements Serializable {
    private static final long serialVersionUID = 1L;

    private long boxId;
    private long id;
}
