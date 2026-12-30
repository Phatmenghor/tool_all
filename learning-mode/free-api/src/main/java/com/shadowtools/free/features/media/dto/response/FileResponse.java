package com.shadowtools.free.features.media.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

/** An uploaded image; the url is missing only for old rows that still hold their bytes. */
@Data
public class FileResponse {
    private long id;
    private long size;
    private String type;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String url;
}
