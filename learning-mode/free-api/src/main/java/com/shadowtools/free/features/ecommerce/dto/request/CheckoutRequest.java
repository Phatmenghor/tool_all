package com.shadowtools.free.features.ecommerce.dto.request;

import lombok.Data;

/** Body of POST /ecommerce/checkout. */
@Data
public class CheckoutRequest {

    /** The cart to turn into an order; a missing or unknown cart is a 404. */
    private Long cartId;
}
