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
import com.shadowtools.free.features.ecommerce.dto.request.CheckoutRequest;
import com.shadowtools.free.features.ecommerce.service.impl.CheckoutServiceImpl;

class CheckoutServiceImplTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final SandboxAccess access = mock(SandboxAccess.class);
    private final ResourceRepository repository = mock(ResourceRepository.class);
    private final CheckoutServiceImpl service = new CheckoutServiceImpl(access, repository, Clock.fixed(Instant.ofEpochSecond(10), ZoneOffset.UTC), JSON);
    private final MockHttpServletRequest request = new MockHttpServletRequest();

    private ObjectNode node(String json) throws Exception {
        return (ObjectNode) JSON.readTree(json);
    }

    private CheckoutRequest cart(long id) {
        CheckoutRequest body = new CheckoutRequest();
        body.setCartId(id);

        return body;
    }

    private void world(String cartItems, String products) throws Exception {
        Policy policy = new Policy();
        policy.setMaxRecords(100);
        when(access.policy(false)).thenReturn(policy);
        when(access.authorize(request, policy, "ecommerce", "")).thenReturn(5L);
        when(repository.visible(5L, "ecommerce/carts")).thenReturn(new TreeMap<>(Map.of(1L, node("{\"id\":1,\"userId\":9}"))));
        var items = new TreeMap<Long, ObjectNode>();
        if (!cartItems.isEmpty()) {
            items.put(10L, node(cartItems));
        }
        when(repository.visible(5L, "ecommerce/cart-items")).thenReturn(items);
        when(repository.visible(5L, "ecommerce/products")).thenReturn(new TreeMap<>(Map.of(3L, node(products))));
        when(repository.next(5L)).thenReturn(2001L, 2002L);
    }

    @Test
    void aMissingOrUnknownCartIsNotFound() throws Exception {
        world("", "{\"id\":3,\"price\":2.5,\"stock\":10}");

        assertThat(assertThrows(ApiException.class, () -> service.checkout(request, cart(99))).getStatus()).isEqualTo(404);
        assertThat(assertThrows(ApiException.class, () -> service.checkout(request, null)).getStatus()).isEqualTo(404);
    }

    @Test
    void anEmptyCartIsAConflict() throws Exception {
        world("", "{\"id\":3,\"price\":2.5,\"stock\":10}");

        assertThat(assertThrows(ApiException.class, () -> service.checkout(request, cart(1))).getStatus()).isEqualTo(409);
    }

    @Test
    void notEnoughStockChangesNothing() throws Exception {
        world("{\"id\":10,\"cartId\":1,\"productId\":3,\"quantity\":5}", "{\"id\":3,\"price\":2.5,\"stock\":2}");

        assertThat(assertThrows(ApiException.class, () -> service.checkout(request, cart(1))).getMessage()).isEqualTo("INSUFFICIENT_STOCK");
        verify(repository, never()).save(anyLong(), any(), anyLong(), any(), anyInt());
    }

    @Test
    void checkoutTakesStockAndCreatesTheOrder() throws Exception {
        world("{\"id\":10,\"cartId\":1,\"productId\":3,\"quantity\":4}", "{\"id\":3,\"price\":2.5,\"stock\":10}");

        ObjectNode order = service.checkout(request, cart(1));

        assertThat(order.path("id").asLong()).isEqualTo(2001);
        assertThat(order.path("total").asDouble()).isEqualTo(10.0);
        assertThat(order.path("userId").asLong()).isEqualTo(9);
        verify(repository).save(eq(5L), eq("ecommerce/products"), eq(3L), any(), eq(100));
        verify(repository).save(eq(5L), eq("ecommerce/cart-items"), eq(10L), eq(null), eq(100));
        verify(repository).save(eq(5L), eq("ecommerce/orders"), eq(2001L), any(), eq(100));
    }
}
