package com.shadowtools.exception;

import org.slf4j.MDC;

final class ErrorResponses {

    private ErrorResponses() {}

    static void tagResponse(String message) {
        if (message != null) MDC.put("responseMessage", message);
    }
}
