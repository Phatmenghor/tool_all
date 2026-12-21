package com.shadowtools.free.features.ecommerce.catalog.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "ecommerce/products",
        constraints = {PRODUCT})
public class Product extends BaseEntity {
    private Number price;
    private Number stock;
    private String thumbnail;

    @Relation("ecommerce/categories")
    private Long categoryId;

    @Relation("ecommerce/brands")
    private Long brandId;
}
