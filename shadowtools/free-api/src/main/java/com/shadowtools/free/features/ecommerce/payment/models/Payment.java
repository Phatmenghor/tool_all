package com.shadowtools.free.features.ecommerce.payment.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "ecommerce/payments",
        constraints = {TOTAL})
public class Payment extends BaseEntity {
    private Number total;

    @Relation("ecommerce/orders")
    private Long orderId;
}
