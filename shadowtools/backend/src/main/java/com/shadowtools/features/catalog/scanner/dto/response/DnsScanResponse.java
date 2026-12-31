package com.shadowtools.features.catalog.scanner.dto.response;

import java.util.List;
import java.util.Map;

public record DnsScanResponse(String name, List<Result> results, long totalMs) {

    public record Result(String type, String status, List<Record> records) {}

    public record Record(String name, long ttl, String data, Map<String, Object> fields) {}
}
