package com.movie.features.masterdata.models;

import com.movie.shared.enums.EntityStatus;

/** Fields the shared catalog mapper edits on a concrete catalog entity. */
public interface NamedCatalogEntry {
    Long getCatalogId();

    void setName(String name);
    void setNameKm(String nameKm);
    void setDescription(String description);
    void setSortOrder(int sortOrder);
    void setStatus(EntityStatus status);
}
