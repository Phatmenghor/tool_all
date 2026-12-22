package com.shadowtools.free.features.ecommerce.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.features.ecommerce.dto.request.CheckoutRequest;
import jakarta.servlet.http.HttpServletRequest;

/** Turns a sandbox cart into an order. */
public interface CheckoutService {

    /** Moves the cart's items into a new order, takes the stock and returns the order. */
    ObjectNode checkout(HttpServletRequest request, CheckoutRequest body);
}
