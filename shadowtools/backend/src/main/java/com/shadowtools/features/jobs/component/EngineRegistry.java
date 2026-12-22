package com.shadowtools.features.jobs.component;

import com.shadowtools.exception.BusinessException;
import org.springframework.stereotype.Component;

/** Allowlist for server execution. Browser engines are registered in the client manifest. */
@Component
public class EngineRegistry {
    private static final String SLIDE_RENDERER = "powerpoint-to-images";

    public boolean isRegistered(String code) {
        return SLIDE_RENDERER.equals(code) || "free-api".equals(code);
    }

    /** Resolves a registered engine to the worker route or raises a public error. */
    public String requireWorkerSlug(String code) {
        if (!SLIDE_RENDERER.equals(code)) {
            throw BusinessException.unprocessable("Unknown or unregistered engine code: " + code);
        }
        return code;
    }
}
