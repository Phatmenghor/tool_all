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
        value = "ecommerce/orders",
        constraints = {TOTAL})
public class Order extends BaseEntity {
    private Number total;

    @Relation("users")
    private Long userId;
}
