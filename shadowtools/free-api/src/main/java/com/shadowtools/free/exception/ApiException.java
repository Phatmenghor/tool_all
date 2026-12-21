package com.shadowtools.free.exception;

import lombok.Getter;

@Getter
public class ApiException extends RuntimeException {
    private final int status;

    public ApiException(int status, String code) {
        super(code);
        this.status = status;
    }

    public static void require(boolean valid, int status, String code) {
        if (!valid) throw new ApiException(status, code);
    }
}
