package com.shadowtools.free.features.ecommerce.service;

import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;

/** Cancels orders of the caller's sandbox. */
public interface OrderCancellationService {

    /** Marks the order cancelled; 404 when unknown and 409 when it is already cancelled. */
    ObjectNode cancel(HttpServletRequest request, long id);
}
