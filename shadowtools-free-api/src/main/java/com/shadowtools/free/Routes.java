package com.shadowtools.free;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import io.swagger.v3.oas.annotations.Operation;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;

@RestController
class Routes {
    private final Playground api;
    Routes(Playground api) { this.api = api; }

    @GetMapping("/api/v1/users")
    @Operation(operationId="get_api_v1_users")
    ResponseEntity<?> get_api_v1_users(HttpServletRequest request) {
        return api.run("users", 0, null, request);
    }

    @GetMapping("/api/v1/users/all")
    @Operation(operationId="get_api_v1_users_all")
    ResponseEntity<?> get_api_v1_users_all(HttpServletRequest request) {
        return api.run("users/all", 0, null, request);
    }

    @GetMapping("/api/v1/users/{id}")
    @Operation(operationId="get_api_v1_users_id")
    ResponseEntity<?> get_api_v1_users_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("users/{id}", id, null, request);
    }

    @PostMapping("/api/v1/users")
    @Operation(operationId="post_api_v1_users")
    ResponseEntity<?> post_api_v1_users(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("users", 0, body, request);
    }

    @PutMapping("/api/v1/users/{id}")
    @Operation(operationId="put_api_v1_users_id")
    ResponseEntity<?> put_api_v1_users_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("users/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/users/{id}")
    @Operation(operationId="patch_api_v1_users_id")
    ResponseEntity<?> patch_api_v1_users_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("users/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/users/{id}")
    @Operation(operationId="delete_api_v1_users_id")
    ResponseEntity<?> delete_api_v1_users_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("users/{id}", id, null, request);
    }

    @GetMapping("/api/v1/roles")
    @Operation(operationId="get_api_v1_roles")
    ResponseEntity<?> get_api_v1_roles(HttpServletRequest request) {
        return api.run("roles", 0, null, request);
    }

    @GetMapping("/api/v1/roles/all")
    @Operation(operationId="get_api_v1_roles_all")
    ResponseEntity<?> get_api_v1_roles_all(HttpServletRequest request) {
        return api.run("roles/all", 0, null, request);
    }

    @GetMapping("/api/v1/roles/{id}")
    @Operation(operationId="get_api_v1_roles_id")
    ResponseEntity<?> get_api_v1_roles_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("roles/{id}", id, null, request);
    }

    @PostMapping("/api/v1/roles")
    @Operation(operationId="post_api_v1_roles")
    ResponseEntity<?> post_api_v1_roles(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("roles", 0, body, request);
    }

    @PutMapping("/api/v1/roles/{id}")
    @Operation(operationId="put_api_v1_roles_id")
    ResponseEntity<?> put_api_v1_roles_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("roles/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/roles/{id}")
    @Operation(operationId="patch_api_v1_roles_id")
    ResponseEntity<?> patch_api_v1_roles_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("roles/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/roles/{id}")
    @Operation(operationId="delete_api_v1_roles_id")
    ResponseEntity<?> delete_api_v1_roles_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("roles/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/categories")
    @Operation(operationId="get_api_v1_ecommerce_categories")
    ResponseEntity<?> get_api_v1_ecommerce_categories(HttpServletRequest request) {
        return api.run("ecommerce/categories", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/categories/all")
    @Operation(operationId="get_api_v1_ecommerce_categories_all")
    ResponseEntity<?> get_api_v1_ecommerce_categories_all(HttpServletRequest request) {
        return api.run("ecommerce/categories/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/categories/{id}")
    @Operation(operationId="get_api_v1_ecommerce_categories_id")
    ResponseEntity<?> get_api_v1_ecommerce_categories_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/categories/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/categories")
    @Operation(operationId="post_api_v1_ecommerce_categories")
    ResponseEntity<?> post_api_v1_ecommerce_categories(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/categories", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/categories/{id}")
    @Operation(operationId="put_api_v1_ecommerce_categories_id")
    ResponseEntity<?> put_api_v1_ecommerce_categories_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/categories/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/categories/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_categories_id")
    ResponseEntity<?> patch_api_v1_ecommerce_categories_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/categories/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/categories/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_categories_id")
    ResponseEntity<?> delete_api_v1_ecommerce_categories_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/categories/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/brands")
    @Operation(operationId="get_api_v1_ecommerce_brands")
    ResponseEntity<?> get_api_v1_ecommerce_brands(HttpServletRequest request) {
        return api.run("ecommerce/brands", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/brands/all")
    @Operation(operationId="get_api_v1_ecommerce_brands_all")
    ResponseEntity<?> get_api_v1_ecommerce_brands_all(HttpServletRequest request) {
        return api.run("ecommerce/brands/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/brands/{id}")
    @Operation(operationId="get_api_v1_ecommerce_brands_id")
    ResponseEntity<?> get_api_v1_ecommerce_brands_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/brands/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/brands")
    @Operation(operationId="post_api_v1_ecommerce_brands")
    ResponseEntity<?> post_api_v1_ecommerce_brands(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/brands", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/brands/{id}")
    @Operation(operationId="put_api_v1_ecommerce_brands_id")
    ResponseEntity<?> put_api_v1_ecommerce_brands_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/brands/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/brands/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_brands_id")
    ResponseEntity<?> patch_api_v1_ecommerce_brands_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/brands/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/brands/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_brands_id")
    ResponseEntity<?> delete_api_v1_ecommerce_brands_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/brands/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/products")
    @Operation(operationId="get_api_v1_ecommerce_products")
    ResponseEntity<?> get_api_v1_ecommerce_products(HttpServletRequest request) {
        return api.run("ecommerce/products", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/products/all")
    @Operation(operationId="get_api_v1_ecommerce_products_all")
    ResponseEntity<?> get_api_v1_ecommerce_products_all(HttpServletRequest request) {
        return api.run("ecommerce/products/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/products/{id}")
    @Operation(operationId="get_api_v1_ecommerce_products_id")
    ResponseEntity<?> get_api_v1_ecommerce_products_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/products/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/products")
    @Operation(operationId="post_api_v1_ecommerce_products")
    ResponseEntity<?> post_api_v1_ecommerce_products(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/products", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/products/{id}")
    @Operation(operationId="put_api_v1_ecommerce_products_id")
    ResponseEntity<?> put_api_v1_ecommerce_products_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/products/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/products/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_products_id")
    ResponseEntity<?> patch_api_v1_ecommerce_products_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/products/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/products/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_products_id")
    ResponseEntity<?> delete_api_v1_ecommerce_products_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/products/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/carts")
    @Operation(operationId="get_api_v1_ecommerce_carts")
    ResponseEntity<?> get_api_v1_ecommerce_carts(HttpServletRequest request) {
        return api.run("ecommerce/carts", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/carts/all")
    @Operation(operationId="get_api_v1_ecommerce_carts_all")
    ResponseEntity<?> get_api_v1_ecommerce_carts_all(HttpServletRequest request) {
        return api.run("ecommerce/carts/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/carts/{id}")
    @Operation(operationId="get_api_v1_ecommerce_carts_id")
    ResponseEntity<?> get_api_v1_ecommerce_carts_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/carts/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/carts")
    @Operation(operationId="post_api_v1_ecommerce_carts")
    ResponseEntity<?> post_api_v1_ecommerce_carts(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/carts", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/carts/{id}")
    @Operation(operationId="put_api_v1_ecommerce_carts_id")
    ResponseEntity<?> put_api_v1_ecommerce_carts_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/carts/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/carts/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_carts_id")
    ResponseEntity<?> patch_api_v1_ecommerce_carts_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/carts/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/carts/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_carts_id")
    ResponseEntity<?> delete_api_v1_ecommerce_carts_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/carts/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/cart-items")
    @Operation(operationId="get_api_v1_ecommerce_cart_items")
    ResponseEntity<?> get_api_v1_ecommerce_cart_items(HttpServletRequest request) {
        return api.run("ecommerce/cart-items", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/cart-items/all")
    @Operation(operationId="get_api_v1_ecommerce_cart_items_all")
    ResponseEntity<?> get_api_v1_ecommerce_cart_items_all(HttpServletRequest request) {
        return api.run("ecommerce/cart-items/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/cart-items/{id}")
    @Operation(operationId="get_api_v1_ecommerce_cart_items_id")
    ResponseEntity<?> get_api_v1_ecommerce_cart_items_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/cart-items/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/cart-items")
    @Operation(operationId="post_api_v1_ecommerce_cart_items")
    ResponseEntity<?> post_api_v1_ecommerce_cart_items(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/cart-items", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/cart-items/{id}")
    @Operation(operationId="put_api_v1_ecommerce_cart_items_id")
    ResponseEntity<?> put_api_v1_ecommerce_cart_items_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/cart-items/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/cart-items/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_cart_items_id")
    ResponseEntity<?> patch_api_v1_ecommerce_cart_items_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/cart-items/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/cart-items/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_cart_items_id")
    ResponseEntity<?> delete_api_v1_ecommerce_cart_items_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/cart-items/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/orders")
    @Operation(operationId="get_api_v1_ecommerce_orders")
    ResponseEntity<?> get_api_v1_ecommerce_orders(HttpServletRequest request) {
        return api.run("ecommerce/orders", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/orders/all")
    @Operation(operationId="get_api_v1_ecommerce_orders_all")
    ResponseEntity<?> get_api_v1_ecommerce_orders_all(HttpServletRequest request) {
        return api.run("ecommerce/orders/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/orders/{id}")
    @Operation(operationId="get_api_v1_ecommerce_orders_id")
    ResponseEntity<?> get_api_v1_ecommerce_orders_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/orders/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/orders")
    @Operation(operationId="post_api_v1_ecommerce_orders")
    ResponseEntity<?> post_api_v1_ecommerce_orders(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/orders", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/orders/{id}")
    @Operation(operationId="put_api_v1_ecommerce_orders_id")
    ResponseEntity<?> put_api_v1_ecommerce_orders_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/orders/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/orders/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_orders_id")
    ResponseEntity<?> patch_api_v1_ecommerce_orders_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/orders/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/orders/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_orders_id")
    ResponseEntity<?> delete_api_v1_ecommerce_orders_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/orders/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/order-items")
    @Operation(operationId="get_api_v1_ecommerce_order_items")
    ResponseEntity<?> get_api_v1_ecommerce_order_items(HttpServletRequest request) {
        return api.run("ecommerce/order-items", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/order-items/all")
    @Operation(operationId="get_api_v1_ecommerce_order_items_all")
    ResponseEntity<?> get_api_v1_ecommerce_order_items_all(HttpServletRequest request) {
        return api.run("ecommerce/order-items/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/order-items/{id}")
    @Operation(operationId="get_api_v1_ecommerce_order_items_id")
    ResponseEntity<?> get_api_v1_ecommerce_order_items_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/order-items/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/order-items")
    @Operation(operationId="post_api_v1_ecommerce_order_items")
    ResponseEntity<?> post_api_v1_ecommerce_order_items(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/order-items", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/order-items/{id}")
    @Operation(operationId="put_api_v1_ecommerce_order_items_id")
    ResponseEntity<?> put_api_v1_ecommerce_order_items_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/order-items/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/order-items/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_order_items_id")
    ResponseEntity<?> patch_api_v1_ecommerce_order_items_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/order-items/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/order-items/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_order_items_id")
    ResponseEntity<?> delete_api_v1_ecommerce_order_items_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/order-items/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/wishlists")
    @Operation(operationId="get_api_v1_ecommerce_wishlists")
    ResponseEntity<?> get_api_v1_ecommerce_wishlists(HttpServletRequest request) {
        return api.run("ecommerce/wishlists", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/wishlists/all")
    @Operation(operationId="get_api_v1_ecommerce_wishlists_all")
    ResponseEntity<?> get_api_v1_ecommerce_wishlists_all(HttpServletRequest request) {
        return api.run("ecommerce/wishlists/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/wishlists/{id}")
    @Operation(operationId="get_api_v1_ecommerce_wishlists_id")
    ResponseEntity<?> get_api_v1_ecommerce_wishlists_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/wishlists/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/wishlists")
    @Operation(operationId="post_api_v1_ecommerce_wishlists")
    ResponseEntity<?> post_api_v1_ecommerce_wishlists(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/wishlists", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/wishlists/{id}")
    @Operation(operationId="put_api_v1_ecommerce_wishlists_id")
    ResponseEntity<?> put_api_v1_ecommerce_wishlists_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/wishlists/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/wishlists/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_wishlists_id")
    ResponseEntity<?> patch_api_v1_ecommerce_wishlists_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/wishlists/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/wishlists/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_wishlists_id")
    ResponseEntity<?> delete_api_v1_ecommerce_wishlists_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/wishlists/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/reviews")
    @Operation(operationId="get_api_v1_ecommerce_reviews")
    ResponseEntity<?> get_api_v1_ecommerce_reviews(HttpServletRequest request) {
        return api.run("ecommerce/reviews", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/reviews/all")
    @Operation(operationId="get_api_v1_ecommerce_reviews_all")
    ResponseEntity<?> get_api_v1_ecommerce_reviews_all(HttpServletRequest request) {
        return api.run("ecommerce/reviews/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/reviews/{id}")
    @Operation(operationId="get_api_v1_ecommerce_reviews_id")
    ResponseEntity<?> get_api_v1_ecommerce_reviews_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/reviews/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/reviews")
    @Operation(operationId="post_api_v1_ecommerce_reviews")
    ResponseEntity<?> post_api_v1_ecommerce_reviews(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/reviews", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/reviews/{id}")
    @Operation(operationId="put_api_v1_ecommerce_reviews_id")
    ResponseEntity<?> put_api_v1_ecommerce_reviews_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/reviews/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/reviews/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_reviews_id")
    ResponseEntity<?> patch_api_v1_ecommerce_reviews_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/reviews/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/reviews/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_reviews_id")
    ResponseEntity<?> delete_api_v1_ecommerce_reviews_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/reviews/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/payments")
    @Operation(operationId="get_api_v1_ecommerce_payments")
    ResponseEntity<?> get_api_v1_ecommerce_payments(HttpServletRequest request) {
        return api.run("ecommerce/payments", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/payments/all")
    @Operation(operationId="get_api_v1_ecommerce_payments_all")
    ResponseEntity<?> get_api_v1_ecommerce_payments_all(HttpServletRequest request) {
        return api.run("ecommerce/payments/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/payments/{id}")
    @Operation(operationId="get_api_v1_ecommerce_payments_id")
    ResponseEntity<?> get_api_v1_ecommerce_payments_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/payments/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/payments")
    @Operation(operationId="post_api_v1_ecommerce_payments")
    ResponseEntity<?> post_api_v1_ecommerce_payments(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/payments", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/payments/{id}")
    @Operation(operationId="put_api_v1_ecommerce_payments_id")
    ResponseEntity<?> put_api_v1_ecommerce_payments_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/payments/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/payments/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_payments_id")
    ResponseEntity<?> patch_api_v1_ecommerce_payments_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/payments/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/payments/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_payments_id")
    ResponseEntity<?> delete_api_v1_ecommerce_payments_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/payments/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/addresses")
    @Operation(operationId="get_api_v1_ecommerce_addresses")
    ResponseEntity<?> get_api_v1_ecommerce_addresses(HttpServletRequest request) {
        return api.run("ecommerce/addresses", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/addresses/all")
    @Operation(operationId="get_api_v1_ecommerce_addresses_all")
    ResponseEntity<?> get_api_v1_ecommerce_addresses_all(HttpServletRequest request) {
        return api.run("ecommerce/addresses/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/addresses/{id}")
    @Operation(operationId="get_api_v1_ecommerce_addresses_id")
    ResponseEntity<?> get_api_v1_ecommerce_addresses_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/addresses/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/addresses")
    @Operation(operationId="post_api_v1_ecommerce_addresses")
    ResponseEntity<?> post_api_v1_ecommerce_addresses(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/addresses", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/addresses/{id}")
    @Operation(operationId="put_api_v1_ecommerce_addresses_id")
    ResponseEntity<?> put_api_v1_ecommerce_addresses_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/addresses/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/addresses/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_addresses_id")
    ResponseEntity<?> patch_api_v1_ecommerce_addresses_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/addresses/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/addresses/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_addresses_id")
    ResponseEntity<?> delete_api_v1_ecommerce_addresses_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/addresses/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/coupons")
    @Operation(operationId="get_api_v1_ecommerce_coupons")
    ResponseEntity<?> get_api_v1_ecommerce_coupons(HttpServletRequest request) {
        return api.run("ecommerce/coupons", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/coupons/all")
    @Operation(operationId="get_api_v1_ecommerce_coupons_all")
    ResponseEntity<?> get_api_v1_ecommerce_coupons_all(HttpServletRequest request) {
        return api.run("ecommerce/coupons/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/coupons/{id}")
    @Operation(operationId="get_api_v1_ecommerce_coupons_id")
    ResponseEntity<?> get_api_v1_ecommerce_coupons_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/coupons/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/coupons")
    @Operation(operationId="post_api_v1_ecommerce_coupons")
    ResponseEntity<?> post_api_v1_ecommerce_coupons(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/coupons", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/coupons/{id}")
    @Operation(operationId="put_api_v1_ecommerce_coupons_id")
    ResponseEntity<?> put_api_v1_ecommerce_coupons_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/coupons/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/coupons/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_coupons_id")
    ResponseEntity<?> patch_api_v1_ecommerce_coupons_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/coupons/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/coupons/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_coupons_id")
    ResponseEntity<?> delete_api_v1_ecommerce_coupons_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/coupons/{id}", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/banners")
    @Operation(operationId="get_api_v1_ecommerce_banners")
    ResponseEntity<?> get_api_v1_ecommerce_banners(HttpServletRequest request) {
        return api.run("ecommerce/banners", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/banners/all")
    @Operation(operationId="get_api_v1_ecommerce_banners_all")
    ResponseEntity<?> get_api_v1_ecommerce_banners_all(HttpServletRequest request) {
        return api.run("ecommerce/banners/all", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/banners/{id}")
    @Operation(operationId="get_api_v1_ecommerce_banners_id")
    ResponseEntity<?> get_api_v1_ecommerce_banners_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/banners/{id}", id, null, request);
    }

    @PostMapping("/api/v1/ecommerce/banners")
    @Operation(operationId="post_api_v1_ecommerce_banners")
    ResponseEntity<?> post_api_v1_ecommerce_banners(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/banners", 0, body, request);
    }

    @PutMapping("/api/v1/ecommerce/banners/{id}")
    @Operation(operationId="put_api_v1_ecommerce_banners_id")
    ResponseEntity<?> put_api_v1_ecommerce_banners_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/banners/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/ecommerce/banners/{id}")
    @Operation(operationId="patch_api_v1_ecommerce_banners_id")
    ResponseEntity<?> patch_api_v1_ecommerce_banners_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/banners/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/ecommerce/banners/{id}")
    @Operation(operationId="delete_api_v1_ecommerce_banners_id")
    ResponseEntity<?> delete_api_v1_ecommerce_banners_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/banners/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/movies")
    @Operation(operationId="get_api_v1_movie_movies")
    ResponseEntity<?> get_api_v1_movie_movies(HttpServletRequest request) {
        return api.run("movie/movies", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/all")
    @Operation(operationId="get_api_v1_movie_movies_all")
    ResponseEntity<?> get_api_v1_movie_movies_all(HttpServletRequest request) {
        return api.run("movie/movies/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/{id}")
    @Operation(operationId="get_api_v1_movie_movies_id")
    ResponseEntity<?> get_api_v1_movie_movies_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/movies/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/movies")
    @Operation(operationId="post_api_v1_movie_movies")
    ResponseEntity<?> post_api_v1_movie_movies(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/movies", 0, body, request);
    }

    @PutMapping("/api/v1/movie/movies/{id}")
    @Operation(operationId="put_api_v1_movie_movies_id")
    ResponseEntity<?> put_api_v1_movie_movies_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/movies/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/movies/{id}")
    @Operation(operationId="patch_api_v1_movie_movies_id")
    ResponseEntity<?> patch_api_v1_movie_movies_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/movies/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/movies/{id}")
    @Operation(operationId="delete_api_v1_movie_movies_id")
    ResponseEntity<?> delete_api_v1_movie_movies_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/movies/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/genres")
    @Operation(operationId="get_api_v1_movie_genres")
    ResponseEntity<?> get_api_v1_movie_genres(HttpServletRequest request) {
        return api.run("movie/genres", 0, null, request);
    }

    @GetMapping("/api/v1/movie/genres/all")
    @Operation(operationId="get_api_v1_movie_genres_all")
    ResponseEntity<?> get_api_v1_movie_genres_all(HttpServletRequest request) {
        return api.run("movie/genres/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/genres/{id}")
    @Operation(operationId="get_api_v1_movie_genres_id")
    ResponseEntity<?> get_api_v1_movie_genres_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/genres/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/genres")
    @Operation(operationId="post_api_v1_movie_genres")
    ResponseEntity<?> post_api_v1_movie_genres(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/genres", 0, body, request);
    }

    @PutMapping("/api/v1/movie/genres/{id}")
    @Operation(operationId="put_api_v1_movie_genres_id")
    ResponseEntity<?> put_api_v1_movie_genres_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/genres/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/genres/{id}")
    @Operation(operationId="patch_api_v1_movie_genres_id")
    ResponseEntity<?> patch_api_v1_movie_genres_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/genres/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/genres/{id}")
    @Operation(operationId="delete_api_v1_movie_genres_id")
    ResponseEntity<?> delete_api_v1_movie_genres_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/genres/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/countries")
    @Operation(operationId="get_api_v1_movie_countries")
    ResponseEntity<?> get_api_v1_movie_countries(HttpServletRequest request) {
        return api.run("movie/countries", 0, null, request);
    }

    @GetMapping("/api/v1/movie/countries/all")
    @Operation(operationId="get_api_v1_movie_countries_all")
    ResponseEntity<?> get_api_v1_movie_countries_all(HttpServletRequest request) {
        return api.run("movie/countries/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/countries/{id}")
    @Operation(operationId="get_api_v1_movie_countries_id")
    ResponseEntity<?> get_api_v1_movie_countries_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/countries/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/countries")
    @Operation(operationId="post_api_v1_movie_countries")
    ResponseEntity<?> post_api_v1_movie_countries(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/countries", 0, body, request);
    }

    @PutMapping("/api/v1/movie/countries/{id}")
    @Operation(operationId="put_api_v1_movie_countries_id")
    ResponseEntity<?> put_api_v1_movie_countries_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/countries/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/countries/{id}")
    @Operation(operationId="patch_api_v1_movie_countries_id")
    ResponseEntity<?> patch_api_v1_movie_countries_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/countries/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/countries/{id}")
    @Operation(operationId="delete_api_v1_movie_countries_id")
    ResponseEntity<?> delete_api_v1_movie_countries_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/countries/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/actors")
    @Operation(operationId="get_api_v1_movie_actors")
    ResponseEntity<?> get_api_v1_movie_actors(HttpServletRequest request) {
        return api.run("movie/actors", 0, null, request);
    }

    @GetMapping("/api/v1/movie/actors/all")
    @Operation(operationId="get_api_v1_movie_actors_all")
    ResponseEntity<?> get_api_v1_movie_actors_all(HttpServletRequest request) {
        return api.run("movie/actors/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/actors/{id}")
    @Operation(operationId="get_api_v1_movie_actors_id")
    ResponseEntity<?> get_api_v1_movie_actors_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/actors/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/actors")
    @Operation(operationId="post_api_v1_movie_actors")
    ResponseEntity<?> post_api_v1_movie_actors(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/actors", 0, body, request);
    }

    @PutMapping("/api/v1/movie/actors/{id}")
    @Operation(operationId="put_api_v1_movie_actors_id")
    ResponseEntity<?> put_api_v1_movie_actors_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/actors/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/actors/{id}")
    @Operation(operationId="patch_api_v1_movie_actors_id")
    ResponseEntity<?> patch_api_v1_movie_actors_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/actors/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/actors/{id}")
    @Operation(operationId="delete_api_v1_movie_actors_id")
    ResponseEntity<?> delete_api_v1_movie_actors_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/actors/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/directors")
    @Operation(operationId="get_api_v1_movie_directors")
    ResponseEntity<?> get_api_v1_movie_directors(HttpServletRequest request) {
        return api.run("movie/directors", 0, null, request);
    }

    @GetMapping("/api/v1/movie/directors/all")
    @Operation(operationId="get_api_v1_movie_directors_all")
    ResponseEntity<?> get_api_v1_movie_directors_all(HttpServletRequest request) {
        return api.run("movie/directors/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/directors/{id}")
    @Operation(operationId="get_api_v1_movie_directors_id")
    ResponseEntity<?> get_api_v1_movie_directors_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/directors/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/directors")
    @Operation(operationId="post_api_v1_movie_directors")
    ResponseEntity<?> post_api_v1_movie_directors(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/directors", 0, body, request);
    }

    @PutMapping("/api/v1/movie/directors/{id}")
    @Operation(operationId="put_api_v1_movie_directors_id")
    ResponseEntity<?> put_api_v1_movie_directors_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/directors/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/directors/{id}")
    @Operation(operationId="patch_api_v1_movie_directors_id")
    ResponseEntity<?> patch_api_v1_movie_directors_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/directors/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/directors/{id}")
    @Operation(operationId="delete_api_v1_movie_directors_id")
    ResponseEntity<?> delete_api_v1_movie_directors_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/directors/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/watchlists")
    @Operation(operationId="get_api_v1_movie_watchlists")
    ResponseEntity<?> get_api_v1_movie_watchlists(HttpServletRequest request) {
        return api.run("movie/watchlists", 0, null, request);
    }

    @GetMapping("/api/v1/movie/watchlists/all")
    @Operation(operationId="get_api_v1_movie_watchlists_all")
    ResponseEntity<?> get_api_v1_movie_watchlists_all(HttpServletRequest request) {
        return api.run("movie/watchlists/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/watchlists/{id}")
    @Operation(operationId="get_api_v1_movie_watchlists_id")
    ResponseEntity<?> get_api_v1_movie_watchlists_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/watchlists/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/watchlists")
    @Operation(operationId="post_api_v1_movie_watchlists")
    ResponseEntity<?> post_api_v1_movie_watchlists(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/watchlists", 0, body, request);
    }

    @PutMapping("/api/v1/movie/watchlists/{id}")
    @Operation(operationId="put_api_v1_movie_watchlists_id")
    ResponseEntity<?> put_api_v1_movie_watchlists_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/watchlists/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/watchlists/{id}")
    @Operation(operationId="patch_api_v1_movie_watchlists_id")
    ResponseEntity<?> patch_api_v1_movie_watchlists_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/watchlists/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/watchlists/{id}")
    @Operation(operationId="delete_api_v1_movie_watchlists_id")
    ResponseEntity<?> delete_api_v1_movie_watchlists_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/watchlists/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/favorites")
    @Operation(operationId="get_api_v1_movie_favorites")
    ResponseEntity<?> get_api_v1_movie_favorites(HttpServletRequest request) {
        return api.run("movie/favorites", 0, null, request);
    }

    @GetMapping("/api/v1/movie/favorites/all")
    @Operation(operationId="get_api_v1_movie_favorites_all")
    ResponseEntity<?> get_api_v1_movie_favorites_all(HttpServletRequest request) {
        return api.run("movie/favorites/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/favorites/{id}")
    @Operation(operationId="get_api_v1_movie_favorites_id")
    ResponseEntity<?> get_api_v1_movie_favorites_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/favorites/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/favorites")
    @Operation(operationId="post_api_v1_movie_favorites")
    ResponseEntity<?> post_api_v1_movie_favorites(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/favorites", 0, body, request);
    }

    @PutMapping("/api/v1/movie/favorites/{id}")
    @Operation(operationId="put_api_v1_movie_favorites_id")
    ResponseEntity<?> put_api_v1_movie_favorites_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/favorites/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/favorites/{id}")
    @Operation(operationId="patch_api_v1_movie_favorites_id")
    ResponseEntity<?> patch_api_v1_movie_favorites_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/favorites/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/favorites/{id}")
    @Operation(operationId="delete_api_v1_movie_favorites_id")
    ResponseEntity<?> delete_api_v1_movie_favorites_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/favorites/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/histories")
    @Operation(operationId="get_api_v1_movie_histories")
    ResponseEntity<?> get_api_v1_movie_histories(HttpServletRequest request) {
        return api.run("movie/histories", 0, null, request);
    }

    @GetMapping("/api/v1/movie/histories/all")
    @Operation(operationId="get_api_v1_movie_histories_all")
    ResponseEntity<?> get_api_v1_movie_histories_all(HttpServletRequest request) {
        return api.run("movie/histories/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/histories/{id}")
    @Operation(operationId="get_api_v1_movie_histories_id")
    ResponseEntity<?> get_api_v1_movie_histories_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/histories/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/histories")
    @Operation(operationId="post_api_v1_movie_histories")
    ResponseEntity<?> post_api_v1_movie_histories(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/histories", 0, body, request);
    }

    @PutMapping("/api/v1/movie/histories/{id}")
    @Operation(operationId="put_api_v1_movie_histories_id")
    ResponseEntity<?> put_api_v1_movie_histories_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/histories/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/histories/{id}")
    @Operation(operationId="patch_api_v1_movie_histories_id")
    ResponseEntity<?> patch_api_v1_movie_histories_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/histories/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/histories/{id}")
    @Operation(operationId="delete_api_v1_movie_histories_id")
    ResponseEntity<?> delete_api_v1_movie_histories_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/histories/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/ratings")
    @Operation(operationId="get_api_v1_movie_ratings")
    ResponseEntity<?> get_api_v1_movie_ratings(HttpServletRequest request) {
        return api.run("movie/ratings", 0, null, request);
    }

    @GetMapping("/api/v1/movie/ratings/all")
    @Operation(operationId="get_api_v1_movie_ratings_all")
    ResponseEntity<?> get_api_v1_movie_ratings_all(HttpServletRequest request) {
        return api.run("movie/ratings/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/ratings/{id}")
    @Operation(operationId="get_api_v1_movie_ratings_id")
    ResponseEntity<?> get_api_v1_movie_ratings_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/ratings/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/ratings")
    @Operation(operationId="post_api_v1_movie_ratings")
    ResponseEntity<?> post_api_v1_movie_ratings(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/ratings", 0, body, request);
    }

    @PutMapping("/api/v1/movie/ratings/{id}")
    @Operation(operationId="put_api_v1_movie_ratings_id")
    ResponseEntity<?> put_api_v1_movie_ratings_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/ratings/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/ratings/{id}")
    @Operation(operationId="patch_api_v1_movie_ratings_id")
    ResponseEntity<?> patch_api_v1_movie_ratings_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/ratings/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/ratings/{id}")
    @Operation(operationId="delete_api_v1_movie_ratings_id")
    ResponseEntity<?> delete_api_v1_movie_ratings_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/ratings/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/reviews")
    @Operation(operationId="get_api_v1_movie_reviews")
    ResponseEntity<?> get_api_v1_movie_reviews(HttpServletRequest request) {
        return api.run("movie/reviews", 0, null, request);
    }

    @GetMapping("/api/v1/movie/reviews/all")
    @Operation(operationId="get_api_v1_movie_reviews_all")
    ResponseEntity<?> get_api_v1_movie_reviews_all(HttpServletRequest request) {
        return api.run("movie/reviews/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/reviews/{id}")
    @Operation(operationId="get_api_v1_movie_reviews_id")
    ResponseEntity<?> get_api_v1_movie_reviews_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/reviews/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/reviews")
    @Operation(operationId="post_api_v1_movie_reviews")
    ResponseEntity<?> post_api_v1_movie_reviews(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/reviews", 0, body, request);
    }

    @PutMapping("/api/v1/movie/reviews/{id}")
    @Operation(operationId="put_api_v1_movie_reviews_id")
    ResponseEntity<?> put_api_v1_movie_reviews_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/reviews/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/reviews/{id}")
    @Operation(operationId="patch_api_v1_movie_reviews_id")
    ResponseEntity<?> patch_api_v1_movie_reviews_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/reviews/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/reviews/{id}")
    @Operation(operationId="delete_api_v1_movie_reviews_id")
    ResponseEntity<?> delete_api_v1_movie_reviews_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/reviews/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/comments")
    @Operation(operationId="get_api_v1_movie_comments")
    ResponseEntity<?> get_api_v1_movie_comments(HttpServletRequest request) {
        return api.run("movie/comments", 0, null, request);
    }

    @GetMapping("/api/v1/movie/comments/all")
    @Operation(operationId="get_api_v1_movie_comments_all")
    ResponseEntity<?> get_api_v1_movie_comments_all(HttpServletRequest request) {
        return api.run("movie/comments/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/comments/{id}")
    @Operation(operationId="get_api_v1_movie_comments_id")
    ResponseEntity<?> get_api_v1_movie_comments_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/comments/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/comments")
    @Operation(operationId="post_api_v1_movie_comments")
    ResponseEntity<?> post_api_v1_movie_comments(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/comments", 0, body, request);
    }

    @PutMapping("/api/v1/movie/comments/{id}")
    @Operation(operationId="put_api_v1_movie_comments_id")
    ResponseEntity<?> put_api_v1_movie_comments_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/comments/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/comments/{id}")
    @Operation(operationId="patch_api_v1_movie_comments_id")
    ResponseEntity<?> patch_api_v1_movie_comments_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/comments/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/comments/{id}")
    @Operation(operationId="delete_api_v1_movie_comments_id")
    ResponseEntity<?> delete_api_v1_movie_comments_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/comments/{id}", id, null, request);
    }

    @GetMapping("/api/v1/movie/banners")
    @Operation(operationId="get_api_v1_movie_banners")
    ResponseEntity<?> get_api_v1_movie_banners(HttpServletRequest request) {
        return api.run("movie/banners", 0, null, request);
    }

    @GetMapping("/api/v1/movie/banners/all")
    @Operation(operationId="get_api_v1_movie_banners_all")
    ResponseEntity<?> get_api_v1_movie_banners_all(HttpServletRequest request) {
        return api.run("movie/banners/all", 0, null, request);
    }

    @GetMapping("/api/v1/movie/banners/{id}")
    @Operation(operationId="get_api_v1_movie_banners_id")
    ResponseEntity<?> get_api_v1_movie_banners_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/banners/{id}", id, null, request);
    }

    @PostMapping("/api/v1/movie/banners")
    @Operation(operationId="post_api_v1_movie_banners")
    ResponseEntity<?> post_api_v1_movie_banners(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/banners", 0, body, request);
    }

    @PutMapping("/api/v1/movie/banners/{id}")
    @Operation(operationId="put_api_v1_movie_banners_id")
    ResponseEntity<?> put_api_v1_movie_banners_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/banners/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/movie/banners/{id}")
    @Operation(operationId="patch_api_v1_movie_banners_id")
    ResponseEntity<?> patch_api_v1_movie_banners_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("movie/banners/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/movie/banners/{id}")
    @Operation(operationId="delete_api_v1_movie_banners_id")
    ResponseEntity<?> delete_api_v1_movie_banners_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/banners/{id}", id, null, request);
    }

    @GetMapping("/api/v1/api-keys")
    @Operation(operationId="get_api_v1_api_keys")
    ResponseEntity<?> get_api_v1_api_keys(HttpServletRequest request) {
        return api.run("api-keys", 0, null, request);
    }

    @GetMapping("/api/v1/api-keys/all")
    @Operation(operationId="get_api_v1_api_keys_all")
    ResponseEntity<?> get_api_v1_api_keys_all(HttpServletRequest request) {
        return api.run("api-keys/all", 0, null, request);
    }

    @GetMapping("/api/v1/api-keys/{id}")
    @Operation(operationId="get_api_v1_api_keys_id")
    ResponseEntity<?> get_api_v1_api_keys_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("api-keys/{id}", id, null, request);
    }

    @PostMapping("/api/v1/api-keys")
    @Operation(operationId="post_api_v1_api_keys")
    ResponseEntity<?> post_api_v1_api_keys(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys", 0, body, request);
    }

    @PutMapping("/api/v1/api-keys/{id}")
    @Operation(operationId="put_api_v1_api_keys_id")
    ResponseEntity<?> put_api_v1_api_keys_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}", id, body, request);
    }

    @PatchMapping("/api/v1/api-keys/{id}")
    @Operation(operationId="patch_api_v1_api_keys_id")
    ResponseEntity<?> patch_api_v1_api_keys_id(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}", id, body, request);
    }

    @DeleteMapping("/api/v1/api-keys/{id}")
    @Operation(operationId="delete_api_v1_api_keys_id")
    ResponseEntity<?> delete_api_v1_api_keys_id(@PathVariable long id, HttpServletRequest request) {
        return api.run("api-keys/{id}", id, null, request);
    }

    @PostMapping("/api/v1/api-keys/{id}/regenerate")
    @Operation(operationId="post_api_v1_api_keys_id_regenerate")
    ResponseEntity<?> post_api_v1_api_keys_id_regenerate(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}/regenerate", id, body, request);
    }

    @PostMapping("/api/v1/api-keys/{id}/extend")
    @Operation(operationId="post_api_v1_api_keys_id_extend")
    ResponseEntity<?> post_api_v1_api_keys_id_extend(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}/extend", id, body, request);
    }

    @PostMapping("/api/v1/api-keys/{id}/enable")
    @Operation(operationId="post_api_v1_api_keys_id_enable")
    ResponseEntity<?> post_api_v1_api_keys_id_enable(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}/enable", id, body, request);
    }

    @PostMapping("/api/v1/api-keys/{id}/disable")
    @Operation(operationId="post_api_v1_api_keys_id_disable")
    ResponseEntity<?> post_api_v1_api_keys_id_disable(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}/disable", id, body, request);
    }

    @PostMapping("/api/v1/api-keys/{id}/revoke")
    @Operation(operationId="post_api_v1_api_keys_id_revoke")
    ResponseEntity<?> post_api_v1_api_keys_id_revoke(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}/revoke", id, body, request);
    }

    @PostMapping("/api/v1/api-keys/{id}/reset")
    @Operation(operationId="post_api_v1_api_keys_id_reset")
    ResponseEntity<?> post_api_v1_api_keys_id_reset(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("api-keys/{id}/reset", id, body, request);
    }

    @GetMapping("/api/v1/api-keys/{id}/usage")
    @Operation(operationId="get_api_v1_api_keys_id_usage")
    ResponseEntity<?> get_api_v1_api_keys_id_usage(@PathVariable long id, HttpServletRequest request) {
        return api.run("api-keys/{id}/usage", id, null, request);
    }

    @GetMapping("/api/v1/api-keys/{id}/statistics")
    @Operation(operationId="get_api_v1_api_keys_id_statistics")
    ResponseEntity<?> get_api_v1_api_keys_id_statistics(@PathVariable long id, HttpServletRequest request) {
        return api.run("api-keys/{id}/statistics", id, null, request);
    }

    @PostMapping("/api/v1/auth/register")
    @Operation(operationId="post_api_v1_auth_register")
    ResponseEntity<?> post_api_v1_auth_register(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/register", 0, body, request);
    }

    @PostMapping("/api/v1/auth/login")
    @Operation(operationId="post_api_v1_auth_login")
    ResponseEntity<?> post_api_v1_auth_login(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/login", 0, body, request);
    }

    @PostMapping("/api/v1/auth/logout")
    @Operation(operationId="post_api_v1_auth_logout")
    ResponseEntity<?> post_api_v1_auth_logout(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/logout", 0, body, request);
    }

    @PostMapping("/api/v1/auth/refresh")
    @Operation(operationId="post_api_v1_auth_refresh")
    ResponseEntity<?> post_api_v1_auth_refresh(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/refresh", 0, body, request);
    }

    @GetMapping("/api/v1/auth/me")
    @Operation(operationId="get_api_v1_auth_me")
    ResponseEntity<?> get_api_v1_auth_me(HttpServletRequest request) {
        return api.run("auth/me", 0, null, request);
    }

    @PutMapping("/api/v1/auth/profile")
    @Operation(operationId="put_api_v1_auth_profile")
    ResponseEntity<?> put_api_v1_auth_profile(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/profile", 0, body, request);
    }

    @PatchMapping("/api/v1/auth/profile")
    @Operation(operationId="patch_api_v1_auth_profile")
    ResponseEntity<?> patch_api_v1_auth_profile(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/profile", 0, body, request);
    }

    @PostMapping("/api/v1/auth/change-password")
    @Operation(operationId="post_api_v1_auth_change_password")
    ResponseEntity<?> post_api_v1_auth_change_password(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/change-password", 0, body, request);
    }

    @PostMapping("/api/v1/auth/forgot-password")
    @Operation(operationId="post_api_v1_auth_forgot_password")
    ResponseEntity<?> post_api_v1_auth_forgot_password(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/forgot-password", 0, body, request);
    }

    @PostMapping("/api/v1/auth/reset-password")
    @Operation(operationId="post_api_v1_auth_reset_password")
    ResponseEntity<?> post_api_v1_auth_reset_password(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("auth/reset-password", 0, body, request);
    }

    @GetMapping("/api/v1/sandbox")
    @Operation(operationId="get_api_v1_sandbox")
    ResponseEntity<?> get_api_v1_sandbox(HttpServletRequest request) {
        return api.run("sandbox", 0, null, request);
    }

    @GetMapping("/api/v1/sandbox/usage")
    @Operation(operationId="get_api_v1_sandbox_usage")
    ResponseEntity<?> get_api_v1_sandbox_usage(HttpServletRequest request) {
        return api.run("sandbox/usage", 0, null, request);
    }

    @GetMapping("/api/v1/sandbox/statistics")
    @Operation(operationId="get_api_v1_sandbox_statistics")
    ResponseEntity<?> get_api_v1_sandbox_statistics(HttpServletRequest request) {
        return api.run("sandbox/statistics", 0, null, request);
    }

    @PostMapping("/api/v1/sandbox/reset")
    @Operation(operationId="post_api_v1_sandbox_reset")
    ResponseEntity<?> post_api_v1_sandbox_reset(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("sandbox/reset", 0, body, request);
    }

    @PostMapping("/api/v1/sandbox/reset/ecommerce")
    @Operation(operationId="post_api_v1_sandbox_reset_ecommerce")
    ResponseEntity<?> post_api_v1_sandbox_reset_ecommerce(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("sandbox/reset/ecommerce", 0, body, request);
    }

    @PostMapping("/api/v1/sandbox/reset/movie")
    @Operation(operationId="post_api_v1_sandbox_reset_movie")
    ResponseEntity<?> post_api_v1_sandbox_reset_movie(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("sandbox/reset/movie", 0, body, request);
    }

    @PostMapping("/api/v1/sandbox/extend")
    @Operation(operationId="post_api_v1_sandbox_extend")
    ResponseEntity<?> post_api_v1_sandbox_extend(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("sandbox/extend", 0, body, request);
    }

    @PostMapping("/api/v1/ecommerce/checkout")
    @Operation(operationId="post_api_v1_ecommerce_checkout")
    ResponseEntity<?> post_api_v1_ecommerce_checkout(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/checkout", 0, body, request);
    }

    @PostMapping("/api/v1/ecommerce/orders/{id}/cancel")
    @Operation(operationId="post_api_v1_ecommerce_orders_id_cancel")
    ResponseEntity<?> post_api_v1_ecommerce_orders_id_cancel(@PathVariable long id, @RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/orders/{id}/cancel", id, body, request);
    }

    @PostMapping("/api/v1/ecommerce/coupons/validate")
    @Operation(operationId="post_api_v1_ecommerce_coupons_validate")
    ResponseEntity<?> post_api_v1_ecommerce_coupons_validate(@RequestBody(required=false) ObjectNode body, HttpServletRequest request) {
        return api.run("ecommerce/coupons/validate", 0, body, request);
    }

    @GetMapping("/api/v1/ecommerce/products/{id}/reviews")
    @Operation(operationId="get_api_v1_ecommerce_products_id_reviews")
    ResponseEntity<?> get_api_v1_ecommerce_products_id_reviews(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/products/{id}/reviews", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/products/{id}/related")
    @Operation(operationId="get_api_v1_ecommerce_products_id_related")
    ResponseEntity<?> get_api_v1_ecommerce_products_id_related(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/products/{id}/related", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/categories/{id}/products")
    @Operation(operationId="get_api_v1_ecommerce_categories_id_products")
    ResponseEntity<?> get_api_v1_ecommerce_categories_id_products(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/categories/{id}/products", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/brands/{id}/products")
    @Operation(operationId="get_api_v1_ecommerce_brands_id_products")
    ResponseEntity<?> get_api_v1_ecommerce_brands_id_products(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/brands/{id}/products", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/orders/{id}/items")
    @Operation(operationId="get_api_v1_ecommerce_orders_id_items")
    ResponseEntity<?> get_api_v1_ecommerce_orders_id_items(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/orders/{id}/items", id, null, request);
    }

    @GetMapping("/api/v1/ecommerce/carts/{id}/items")
    @Operation(operationId="get_api_v1_ecommerce_carts_id_items")
    ResponseEntity<?> get_api_v1_ecommerce_carts_id_items(@PathVariable long id, HttpServletRequest request) {
        return api.run("ecommerce/carts/{id}/items", id, null, request);
    }

    @GetMapping("/api/v1/movie/movies/trending")
    @Operation(operationId="get_api_v1_movie_movies_trending")
    ResponseEntity<?> get_api_v1_movie_movies_trending(HttpServletRequest request) {
        return api.run("movie/movies/trending", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/popular")
    @Operation(operationId="get_api_v1_movie_movies_popular")
    ResponseEntity<?> get_api_v1_movie_movies_popular(HttpServletRequest request) {
        return api.run("movie/movies/popular", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/latest")
    @Operation(operationId="get_api_v1_movie_movies_latest")
    ResponseEntity<?> get_api_v1_movie_movies_latest(HttpServletRequest request) {
        return api.run("movie/movies/latest", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/featured")
    @Operation(operationId="get_api_v1_movie_movies_featured")
    ResponseEntity<?> get_api_v1_movie_movies_featured(HttpServletRequest request) {
        return api.run("movie/movies/featured", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/top-rated")
    @Operation(operationId="get_api_v1_movie_movies_top_rated")
    ResponseEntity<?> get_api_v1_movie_movies_top_rated(HttpServletRequest request) {
        return api.run("movie/movies/top-rated", 0, null, request);
    }

    @GetMapping("/api/v1/movie/continue-watching")
    @Operation(operationId="get_api_v1_movie_continue_watching")
    ResponseEntity<?> get_api_v1_movie_continue_watching(HttpServletRequest request) {
        return api.run("movie/continue-watching", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/dashboard/summary")
    @Operation(operationId="get_api_v1_ecommerce_dashboard_summary")
    ResponseEntity<?> get_api_v1_ecommerce_dashboard_summary(HttpServletRequest request) {
        return api.run("ecommerce/dashboard/summary", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/dashboard/sales")
    @Operation(operationId="get_api_v1_ecommerce_dashboard_sales")
    ResponseEntity<?> get_api_v1_ecommerce_dashboard_sales(HttpServletRequest request) {
        return api.run("ecommerce/dashboard/sales", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/dashboard/revenue")
    @Operation(operationId="get_api_v1_ecommerce_dashboard_revenue")
    ResponseEntity<?> get_api_v1_ecommerce_dashboard_revenue(HttpServletRequest request) {
        return api.run("ecommerce/dashboard/revenue", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/dashboard/top-products")
    @Operation(operationId="get_api_v1_ecommerce_dashboard_top_products")
    ResponseEntity<?> get_api_v1_ecommerce_dashboard_top_products(HttpServletRequest request) {
        return api.run("ecommerce/dashboard/top-products", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/dashboard/recent-orders")
    @Operation(operationId="get_api_v1_ecommerce_dashboard_recent_orders")
    ResponseEntity<?> get_api_v1_ecommerce_dashboard_recent_orders(HttpServletRequest request) {
        return api.run("ecommerce/dashboard/recent-orders", 0, null, request);
    }

    @GetMapping("/api/v1/ecommerce/dashboard/low-stock")
    @Operation(operationId="get_api_v1_ecommerce_dashboard_low_stock")
    ResponseEntity<?> get_api_v1_ecommerce_dashboard_low_stock(HttpServletRequest request) {
        return api.run("ecommerce/dashboard/low-stock", 0, null, request);
    }

    @GetMapping("/api/v1/movie/dashboard/summary")
    @Operation(operationId="get_api_v1_movie_dashboard_summary")
    ResponseEntity<?> get_api_v1_movie_dashboard_summary(HttpServletRequest request) {
        return api.run("movie/dashboard/summary", 0, null, request);
    }

    @GetMapping("/api/v1/movie/dashboard/views")
    @Operation(operationId="get_api_v1_movie_dashboard_views")
    ResponseEntity<?> get_api_v1_movie_dashboard_views(HttpServletRequest request) {
        return api.run("movie/dashboard/views", 0, null, request);
    }

    @GetMapping("/api/v1/movie/dashboard/top-movies")
    @Operation(operationId="get_api_v1_movie_dashboard_top_movies")
    ResponseEntity<?> get_api_v1_movie_dashboard_top_movies(HttpServletRequest request) {
        return api.run("movie/dashboard/top-movies", 0, null, request);
    }

    @GetMapping("/api/v1/movie/dashboard/top-genres")
    @Operation(operationId="get_api_v1_movie_dashboard_top_genres")
    ResponseEntity<?> get_api_v1_movie_dashboard_top_genres(HttpServletRequest request) {
        return api.run("movie/dashboard/top-genres", 0, null, request);
    }

    @GetMapping("/api/v1/movie/dashboard/recent-movies")
    @Operation(operationId="get_api_v1_movie_dashboard_recent_movies")
    ResponseEntity<?> get_api_v1_movie_dashboard_recent_movies(HttpServletRequest request) {
        return api.run("movie/dashboard/recent-movies", 0, null, request);
    }

    @GetMapping("/api/v1/movie/dashboard/top-rated")
    @Operation(operationId="get_api_v1_movie_dashboard_top_rated")
    ResponseEntity<?> get_api_v1_movie_dashboard_top_rated(HttpServletRequest request) {
        return api.run("movie/dashboard/top-rated", 0, null, request);
    }

    @GetMapping("/api/v1/movie/movies/{id}/related")
    @Operation(operationId="get_api_v1_movie_movies_id_related")
    ResponseEntity<?> get_api_v1_movie_movies_id_related(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/movies/{id}/related", id, null, request);
    }

    @GetMapping("/api/v1/movie/movies/{id}/reviews")
    @Operation(operationId="get_api_v1_movie_movies_id_reviews")
    ResponseEntity<?> get_api_v1_movie_movies_id_reviews(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/movies/{id}/reviews", id, null, request);
    }

    @GetMapping("/api/v1/movie/movies/{id}/comments")
    @Operation(operationId="get_api_v1_movie_movies_id_comments")
    ResponseEntity<?> get_api_v1_movie_movies_id_comments(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/movies/{id}/comments", id, null, request);
    }

    @GetMapping("/api/v1/movie/movies/{id}/ratings")
    @Operation(operationId="get_api_v1_movie_movies_id_ratings")
    ResponseEntity<?> get_api_v1_movie_movies_id_ratings(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/movies/{id}/ratings", id, null, request);
    }

    @GetMapping("/api/v1/movie/genres/{id}/movies")
    @Operation(operationId="get_api_v1_movie_genres_id_movies")
    ResponseEntity<?> get_api_v1_movie_genres_id_movies(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/genres/{id}/movies", id, null, request);
    }

    @GetMapping("/api/v1/movie/countries/{id}/movies")
    @Operation(operationId="get_api_v1_movie_countries_id_movies")
    ResponseEntity<?> get_api_v1_movie_countries_id_movies(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/countries/{id}/movies", id, null, request);
    }

    @GetMapping("/api/v1/movie/actors/{id}/movies")
    @Operation(operationId="get_api_v1_movie_actors_id_movies")
    ResponseEntity<?> get_api_v1_movie_actors_id_movies(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/actors/{id}/movies", id, null, request);
    }

    @GetMapping("/api/v1/movie/directors/{id}/movies")
    @Operation(operationId="get_api_v1_movie_directors_id_movies")
    ResponseEntity<?> get_api_v1_movie_directors_id_movies(@PathVariable long id, HttpServletRequest request) {
        return api.run("movie/directors/{id}/movies", id, null, request);
    }
}
