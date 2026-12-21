package com.shadowtools.free.features.ecommerce.review.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;
import static com.shadowtools.free.shared.enums.ResourceConstraint.*;

@Getter
@Setter
@Resource(
        value = "ecommerce/reviews",
        constraints = {RATING})
public class EcommerceReview extends BaseEntity {
    private Number rating;

    @Relation("users")
    private Long userId;

    @Relation("ecommerce/products")
    private Long productId;
}
