package com.movie.features.masterdata.service;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.CatalogRequest;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.NamedCatalogEntry;
import com.movie.shared.domain.BaseUUIDEntity;
import com.movie.features.masterdata.repository.NamedCatalogRepository;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.pagination.PaginationUtils;

import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * Search, public list, read, create, update and soft delete shared by categories, movie types and
 * movie groups. Subclasses only choose the entity, repository, mapper and optional save/delete
 * hooks.
 */
@Transactional(readOnly = true)
public abstract class NamedCatalogService<
        E extends BaseUUIDEntity & NamedCatalogEntry, Q extends CatalogRequest, R> {
    private static final String PUBLIC_ORDER_PRIMARY = "sortOrder";
    private static final String PUBLIC_ORDER_SECONDARY = "name";
    private static final String PUBLIC_ORDER_TIE_BREAKER = "catalogId";

    private final NamedCatalogRepository<E> repository;
    private final PaginationMapper pagination;
    private final CatalogMapper mapper;
    private final Function<E, R> toResponse;
    private final Supplier<E> factory;

    protected NamedCatalogService(
            NamedCatalogRepository<E> repository,
            PaginationMapper pagination,
            CatalogMapper mapper,
            Function<E, R> toResponse,
            Supplier<E> factory) {
        this.repository = repository;
        this.pagination = pagination;
        this.mapper = mapper;
        this.toResponse = toResponse;
        this.factory = factory;
    }

    /** Admin list: search by name, newest first (createdAt only). */
    public PaginationResponse<R> search(CatalogFilter filter) {
        // Filter by search text, then page in creation order.
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<E>adminNamedEntries(filter),
                                PaginationUtils.createPageable(filter))
                        .map(toResponse));
    }

    /** Public list: active records in the order set by the administrators. */
    public List<R> published() {
        return repository
                .findAll(
                        CatalogSpecification.<E>publishedNamedEntries(),
                        Sort.by(
                                PUBLIC_ORDER_PRIMARY,
                                PUBLIC_ORDER_SECONDARY,
                                PUBLIC_ORDER_TIE_BREAKER))
                .stream()
                .map(toResponse)
                .toList();
    }

    /** One record by its numeric catalog id. */
    public R get(long id) {
        return toResponse.apply(find(id));
    }

    /** Resolves an optional movie association, reusing its existing entity when unchanged. */
    public E association(Long id, E current, String missingMessage) {
        if (id == null) return null;
        if (current != null && id.equals(current.getCatalogId())) return current;
        return repository
                .findByCatalogIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.badRequest(missingMessage));
    }

    /** Creates a record. */
    @Transactional
    public R create(Q request) {
        return save(factory.get(), request);
    }

    /** Updates a record. */
    @Transactional
    public R update(long id, Q request) {
        return save(find(id), request);
    }

    /** Soft-deletes a record. */
    @Transactional
    public R delete(long id) {
        E record = find(id);
        beforeDelete(record);
        record.softDelete();
        return toResponse.apply(repository.saveAndFlush(record));
    }

    /** Hook for type-specific fields (for example an image); runs before the shared fields. */
    protected void beforeSave(E record, Q request) {}

    /** Hook for clean-up that must happen when a record is deleted. */
    protected void beforeDelete(E record) {}

    private E find(long id) {
        return repository
                .findByCatalogIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.notFound("Record not found"));
    }

    private R save(E record, Q request) {
        // Type-specific fields first, then the shared ones.
        beforeSave(record, request);

        mapper.updateNamedEntry(request, record);
        return toResponse.apply(repository.saveAndFlush(record));
    }
}
