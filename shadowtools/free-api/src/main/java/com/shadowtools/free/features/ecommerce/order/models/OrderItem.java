package com.shadowtools.free.features.ecommerce.order.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "ecommerce/order-items",
        constraints = {ITEM})
public class OrderItem extends BaseEntity {
    private Number quantity;

    @Relation("ecommerce/products")
    private Long productId;

    @Relation("ecommerce/orders")
    private Long orderId;
}
