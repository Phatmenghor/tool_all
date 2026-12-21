package com.shadowtools.free.features.ecommerce.cart.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Resource("ecommerce/carts")
public class Cart extends BaseEntity {
    @Relation("users")
    private Long userId;
}
