package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.exception.BusinessException;
import org.springframework.http.HttpStatus;

import java.util.Map;

/** A target the scanner refuses. Carries only a fixed reason code, never the target. */
public class ScanTargetException extends RuntimeException {
    private static final long serialVersionUID = 1L;


    public enum Kind { INVALID, BLOCKED }

    private final Kind kind;
    private final String reason;

    public ScanTargetException(Kind kind, String reason) {
        super(reason, null, false, false);
        this.kind = kind;
        this.reason = reason;
    }

    public static ScanTargetException invalid(String reason) {
        return new ScanTargetException(Kind.INVALID, reason);
    }

    public static ScanTargetException blocked(String reason) {
        return new ScanTargetException(Kind.BLOCKED, reason);
    }

    public Kind kind() {
        return kind;
    }

    public String reason() {
        return reason;
    }

    /** The public API error. The message is the same sentence for every target. */
    public BusinessException toBusinessException() {
        if (kind == Kind.INVALID) {
            return BusinessException.of(
                    "That address is not valid.",
                    HttpStatus.BAD_REQUEST,
                    "INVALID_TARGET",
                    Map.of("reason", reason));
        }
        return BusinessException.of(
                "That target cannot be scanned.",
                HttpStatus.FORBIDDEN,
                "TARGET_NOT_ALLOWED",
                Map.of("reason", reason));
    }
}
