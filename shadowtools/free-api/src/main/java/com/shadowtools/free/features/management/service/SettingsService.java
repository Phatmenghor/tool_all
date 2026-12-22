package com.shadowtools.free.features.management.service;

import com.shadowtools.free.shared.component.AccountBridge;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;

/** Contract of SettingsService; see SettingsServiceImpl. */
public interface SettingsService {

    Map<String, Object> read(HttpServletRequest r);

    Map<String, Object> save(Map<String, Object> body, HttpServletRequest r);
}
