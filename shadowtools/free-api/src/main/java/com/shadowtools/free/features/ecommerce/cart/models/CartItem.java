package com.shadowtools.free.features.ecommerce.cart.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "ecommerce/cart-items",
        constraints = {ITEM})
public class CartItem extends BaseEntity {
    private Number quantity;

    @Relation("ecommerce/products")
    private Long productId;

    @Relation("ecommerce/carts")
    private Long cartId;
}
