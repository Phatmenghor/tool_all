package com.shadowtools.free.features.ecommerce.coupon.models;

import com.shadowtools.free.shared.domain.BaseEntity;
import com.shadowtools.free.shared.domain.Resource;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Resource("ecommerce/coupons")
public class Coupon extends BaseEntity {
    private String code;
    private Number discount;
}
