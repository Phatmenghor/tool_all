package com.shadowtools.free.features.ecommerce.wishlist.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Resource("ecommerce/wishlists")
public class Wishlist extends BaseEntity {
    @Relation("users")
    private Long userId;

    @Relation("ecommerce/products")
    private Long productId;
}
