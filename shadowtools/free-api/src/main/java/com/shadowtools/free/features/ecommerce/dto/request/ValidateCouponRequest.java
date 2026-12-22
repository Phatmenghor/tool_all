package com.shadowtools.free.features.ecommerce.dto.request;

import lombok.Data;

/** Body of POST /ecommerce/coupons/validate. */
@Data
public class ValidateCouponRequest {

    /** The coupon code; a missing or unknown code is a 404. */
    private String code;
}
