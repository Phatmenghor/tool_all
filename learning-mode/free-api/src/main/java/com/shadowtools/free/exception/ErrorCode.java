package com.shadowtools.free.exception;

/** Stable error codes returned in API responses. */
public final class ErrorCode {
    public static final String ALREADY_CANCELLED = "ALREADY_CANCELLED";
    public static final String API_KEY_REQUIRED = "API_KEY_REQUIRED";
    public static final String BODY_REQUIRED = "BODY_REQUIRED";
    public static final String CART_NOT_FOUND = "CART_NOT_FOUND";
    public static final String DUPLICATE = "DUPLICATE";
    public static final String DUPLICATE_PARAMETER = "DUPLICATE_PARAMETER";
    public static final String EMPTY_CART = "EMPTY_CART";
    public static final String INSUFFICIENT_STOCK = "INSUFFICIENT_STOCK";
    public static final String INVALID_COUPON = "INVALID_COUPON";
    public static final String INVALID_EXTENSION = "INVALID_EXTENSION";
    public static final String INVALID_FIELD = "INVALID_FIELD";
    public static final String INVALID_FILTER = "INVALID_FILTER";
    public static final String INVALID_ID = "INVALID_ID";
    public static final String INVALID_PAGE = "INVALID_PAGE";
    public static final String INVALID_RELATION = "INVALID_RELATION";
    public static final String INVALID_VALUE = "INVALID_VALUE";
    public static final String IN_USE = "IN_USE";
    public static final String NOT_FOUND = "NOT_FOUND";
    public static final String PROTECTED_RECORD = "PROTECTED_RECORD";
    public static final String RECORD_LIMIT = "RECORD_LIMIT";
    public static final String REQUIRED_FIELD = "REQUIRED_FIELD";

    private ErrorCode() {}
}
