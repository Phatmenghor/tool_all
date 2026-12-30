package com.shadowtools.free.features.ecommerce.service.impl;

import static com.shadowtools.free.exception.ApiException.require;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.exception.ErrorCode;
import com.shadowtools.free.features.ecommerce.dto.request.CheckoutRequest;
import com.shadowtools.free.features.ecommerce.service.CheckoutService;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.security.SandboxAccess;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Turns a sandbox cart into an order and updates product stock. */
@Service
@RequiredArgsConstructor
public class CheckoutServiceImpl implements CheckoutService {

    private final SandboxAccess access;
    private final ResourceRepository repository;
    private final Clock clock;
    private final ObjectMapper json;

    @Override
    @Transactional
    public ObjectNode checkout(HttpServletRequest request, CheckoutRequest body) {
        Policy policy = access.policy(false);
        long box = access.authorize(request, policy, "ecommerce", "");
        int limit = policy.getMaxRecords();

        // The cart must exist and hold at least one item
        long cart = body == null || body.getCartId() == null ? 0 : body.getCartId();
        var carts = repository.visible(box, "ecommerce/carts");
        require(carts.containsKey(cart), 404, ErrorCode.CART_NOT_FOUND);
        var items = repository.visible(box, "ecommerce/cart-items").values().stream().filter(i -> i.path("cartId").asLong() == cart).toList();
        require(!items.isEmpty(), 409, ErrorCode.EMPTY_CART);

        // Take each item's quantity from the product's stock and add up the total
        var products = repository.visible(box, "ecommerce/products");
        long order = repository.next(box);
        double total = 0;
        for (var item : items) {
            long product = item.path("productId").asLong();
            var copy = products.get(product).deepCopy();
            int quantity = item.path("quantity").asInt();
            int stock = copy.path("stock").asInt();
            require(stock >= quantity, 409, ErrorCode.INSUFFICIENT_STOCK);

            total += quantity * copy.path("price").asDouble();
            products.put(product, copy.put("stock", stock - quantity));
            repository.save(box, "ecommerce/products", product, copy, limit);
            moveToOrder(box, order, item, limit);
        }

        // Record the order
        ObjectNode created = json.createObjectNode()
                .put("id", order)
                .put("total", total)
                .put("userId", carts.get(cart).path("userId").asLong())
                .put("createdAt", clock.instant().toString())
                .put("status", "ACTIVE");
        repository.save(box, "ecommerce/orders", order, created, limit);

        return created;
    }

    /** Copies a cart item into the order and removes it from the cart. */
    private void moveToOrder(long box, long order, ObjectNode item, int limit) {
        long line = repository.next(box);
        var entry = item.deepCopy().put("orderId", order).put("id", line);
        entry.remove("cartId");
        repository.save(box, "ecommerce/order-items", line, entry, limit);
        repository.save(box, "ecommerce/cart-items", item.path("id").asLong(), null, limit);
    }
}
