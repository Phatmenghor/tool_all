package com.shadowtools.free.features.ecommerce.address.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Relation;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Resource("ecommerce/addresses")
public class Address extends BaseEntity {
    @Relation("users")
    private Long userId;
}
