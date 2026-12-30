package com.shadowtools.free.features.management.service;

import com.shadowtools.free.features.management.dto.request.UpdateSettingsRequest;
import com.shadowtools.free.features.management.dto.response.SettingsResponse;
import jakarta.servlet.http.HttpServletRequest;

/** Platform settings; only the service bridge may read or change them. */
public interface SettingsService {

    SettingsResponse read(HttpServletRequest request);

    /** Replaces every setting and records who did it. */
    SettingsResponse save(HttpServletRequest request, UpdateSettingsRequest body);
}
