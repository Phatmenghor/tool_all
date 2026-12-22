package com.shadowtools.free.features.ecommerce.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import com.shadowtools.free.features.ecommerce.dto.request.ValidateCouponRequest;
import com.shadowtools.free.features.ecommerce.service.impl.CouponValidationServiceImpl;
import com.shadowtools.free.features.ecommerce.service.impl.OrderCancellationServiceImpl;

class CouponAndCancellationServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final SandboxAccess access = mock(SandboxAccess.class);
    private final ResourceRepository repository = mock(ResourceRepository.class);
    private final MockHttpServletRequest request = new MockHttpServletRequest();

    private ObjectNode node(String json) throws Exception {
        return (ObjectNode) JSON.readTree(json);
    }

    private void policy() {
        Policy policy = new Policy();
        policy.setMaxRecords(100);
        when(access.policy(false)).thenReturn(policy);
        when(access.authorize(any(), any(), any(), any())).thenReturn(5L);
    }

    private ValidateCouponRequest code(String code) {
        ValidateCouponRequest body = new ValidateCouponRequest();
        body.setCode(code);

        return body;
    }

    @Test
    void onlyAnActiveCouponWithTheExactCodeIsValid() throws Exception {
        policy();
        when(repository.visible(5L, "ecommerce/coupons")).thenReturn(new TreeMap<>(Map.of(
                1L, node("{\"code\":\"SAVE10\",\"status\":\"ACTIVE\"}"),
                2L, node("{\"code\":\"OLD\",\"status\":\"EXPIRED\"}"))));
        var service = new CouponValidationServiceImpl(access, repository);

        assertThat(service.validate(request, code("SAVE10")).path("code").asText()).isEqualTo("SAVE10");
        assertThat(assertThrows(ApiException.class, () -> service.validate(request, code("OLD"))).getStatus()).isEqualTo(404);
        assertThat(assertThrows(ApiException.class, () -> service.validate(request, code("save10"))).getStatus()).isEqualTo(404);
        assertThat(assertThrows(ApiException.class, () -> service.validate(request, null)).getStatus()).isEqualTo(404);
    }

    @Test
    void cancelMarksTheOrderOnceOnly() throws Exception {
        policy();
        var orders = new TreeMap<Long, ObjectNode>(Map.of(7L, node("{\"id\":7,\"status\":\"ACTIVE\"}"), 8L, node("{\"id\":8,\"status\":\"CANCELLED\"}")));
        when(repository.visible(5L, "ecommerce/orders")).thenReturn(orders);
        var service = new OrderCancellationServiceImpl(access, repository);

        assertThat(service.cancel(request, 7).path("status").asText()).isEqualTo("CANCELLED");
        verify(repository).save(eq(5L), eq("ecommerce/orders"), eq(7L), any(), eq(100));
        assertThat(assertThrows(ApiException.class, () -> service.cancel(request, 8)).getStatus()).isEqualTo(409);
        assertThat(assertThrows(ApiException.class, () -> service.cancel(request, 99)).getStatus()).isEqualTo(404);
        assertThat(assertThrows(ApiException.class, () -> service.cancel(request, 0)).getStatus()).isEqualTo(400);
    }
}
