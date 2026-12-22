package com.shadowtools.free.features.management.service;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;

/** Contract of SettingsService; see SettingsServiceImpl. */
public interface SettingsService {

    Map<String, Object> read(HttpServletRequest r);

    Map<String, Object> save(Map<String, Object> body, HttpServletRequest r);
}
