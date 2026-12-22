package com.shadowtools.free.features.ecommerce.order.service.impl;

import com.shadowtools.free.features.ecommerce.order.service.CheckoutService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import com.shadowtools.free.shared.dto.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.shadowtools.free.exception.ApiException.require;
import static com.shadowtools.free.shared.dto.ApiResponse.ok;

/** Turns a sandbox cart into an order and updates product stock. */
@Service
@RequiredArgsConstructor
public class CheckoutServiceImpl implements CheckoutService {
    private final SandboxAccess access;

    private final ResourceRepository repository;
    private final Clock clock;
    private final ObjectMapper json;

    @Override
    public ResponseEntity<? extends ApiResponse<?>> checkout(long box, ObjectNode b, int limit) {
        long cart = b.path("cartId").asLong();
        var carts = repository.visible(box, "ecommerce/carts");
        require(carts.containsKey(cart), 404, ErrorCode.CART_NOT_FOUND);
        var items =
                repository.visible(box, "ecommerce/cart-items").values().stream()
                        .filter(i -> i.path("cartId").asLong() == cart)
                        .toList();
        require(!items.isEmpty(), 409, ErrorCode.EMPTY_CART);
        var products = repository.visible(box, "ecommerce/products");
        long order = repository.next(box);
        double total = 0;
        for (var item : items) {
            long product = item.path("productId").asLong();
            var copy = products.get(product).deepCopy();
            int qty = item.path("quantity").asInt(), stock = copy.path("stock").asInt();
            require(stock >= qty, 409, ErrorCode.INSUFFICIENT_STOCK);
            total += qty * copy.path("price").asDouble();
            products.put(product, copy.put("stock", stock - qty));
            repository.save(box, "ecommerce/products", product, copy, limit);
            moveCartItem(box, order, item, limit);
        }
        var result =
                json.createObjectNode()
                        .put("id", order)
                        .put("total", total)
                        .put("userId", carts.get(cart).path("userId").asLong())
                        .put("createdAt", clock.instant().toString())
                        .put("status", "ACTIVE");
        repository.save(box, "ecommerce/orders", order, result, limit);
        return ok(result, 201);
    }

    private void moveCartItem(long box, long order, ObjectNode item, int limit) {
        long line = repository.next(box);
        var entry = item.deepCopy().put("orderId", order).put("id", line);
        entry.remove("cartId");
        repository.save(box, "ecommerce/order-items", line, entry, limit);
        repository.save(box, "ecommerce/cart-items", item.path("id").asLong(), null, limit);
    }

    @Transactional
    @Override
    public ResponseEntity<? extends ApiResponse<?>> execute(
            ObjectNode input, HttpServletRequest request) {
        var policy = access.policy(false);
        long box = access.authorize(request, policy, "ecommerce", "");
        var body = input == null ? json.createObjectNode() : input;
        return checkout(box, body, (int) policy.get("max_records"));
    }
}
