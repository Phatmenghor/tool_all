package com.movie.features.masterdata.service;

import static com.movie.shared.constant.MediaHttp.MAX_IMAGE_PATH_LENGTH;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.repository.CategoryRepository;
import com.movie.shared.mapper.PaginationMapper;

import org.springframework.stereotype.Service;

/** Categories: the shared catalog behaviour plus image handling. */
@Service
public class CategoryService
        extends NamedCatalogService<Category, CategoryRequest, CategoryResponse> {
    private final MediaReferences media;

    /** Wires the repository, mapper, pagination and image rules. */
    public CategoryService(
            CategoryRepository repository,
            CatalogMapper mapper,
            PaginationMapper pagination,
            MediaReferences media) {
        super(repository, pagination, mapper, value -> mapper.category(value), Category::new);
        this.media = media;
    }

    @Override
    protected void beforeSave(Category record, CategoryRequest request) {
        if (request.getImage_url() == null) return;

        // Validate the new path, then remove the image it replaces.
        String image = media.asset(request.getImage_url());
        if (image != null && image.length() > MAX_IMAGE_PATH_LENGTH) {
            throw ApiException.badRequest(
                    "Image URL exceeds " + MAX_IMAGE_PATH_LENGTH + " characters");
        }
        media.deleteReplacedPath(record.getImageUrl(), image);
        record.setImageUrl(image);
    }

    @Override
    protected void beforeDelete(Category record) {
        media.deleteReplacedPath(record.getImageUrl(), null);
    }
}
