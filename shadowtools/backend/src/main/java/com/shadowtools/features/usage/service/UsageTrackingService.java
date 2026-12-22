package com.shadowtools.features.usage.service;

import com.shadowtools.features.usage.dto.request.UsageTrackRequest;
import com.shadowtools.features.usage.dto.response.UsageTrackReceipt;

/** Records one row each time someone intentionally opens a tool. */
public interface UsageTrackingService {

    /** Never throws for a duplicate, an unknown tool, a busy visitor or a storage problem. */
    UsageTrackReceipt track(UsageTrackRequest request, String clientIp);
}
