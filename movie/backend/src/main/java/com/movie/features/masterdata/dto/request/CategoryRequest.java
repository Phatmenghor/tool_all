package com.movie.features.masterdata.dto.request;

import static com.movie.features.middleware.media.constant.MediaHttp.MAX_IMAGE_PATH_LENGTH;

import jakarta.validation.constraints.Size;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Create/update body for a category: the shared fields plus an image path. */
@Data
@EqualsAndHashCode(callSuper = true)
public class CategoryRequest extends CatalogRequest {
    @Size(max = MAX_IMAGE_PATH_LENGTH)
    private String image_url;
}
