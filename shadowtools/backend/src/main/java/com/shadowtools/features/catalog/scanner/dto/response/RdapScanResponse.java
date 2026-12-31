package com.shadowtools.features.catalog.scanner.dto.response;

import java.util.List;

/**
 * A trimmed RDAP answer. Only public registration facts are kept: no registrant, contact, vCard,
 * e-mail, phone or address, and no raw RDAP document.
 *
 * @param outcome OK, NOT_FOUND, RATE_LIMITED, UPSTREAM_ERROR, REDIRECT_BLOCKED, TOO_LARGE,
 *     INVALID_RESPONSE, CONNECT_FAILED or TIMEOUT
 * @param status REGISTERED (an RDAP record exists), NOT_FOUND or UNKNOWN
 * @param note a fixed English sentence for NOT_FOUND, else null
 */
public record RdapScanResponse(
        String outcome,
        String domain,
        String unicodeName,
        String status,
        String registrar,
        List<String> statuses,
        String created,
        String updated,
        String expires,
        List<String> nameServers,
        Boolean dnssec,
        String note,
        String source,
        int redirects,
        long totalMs) {}
