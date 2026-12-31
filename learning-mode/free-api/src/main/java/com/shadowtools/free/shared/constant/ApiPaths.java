package com.shadowtools.free.shared.constant;

/** Route paths served by this API; controllers, interceptors and CORS read them from here. */
public final class ApiPaths {

    public static final String API_V1 = "/api/v1";
    public static final String API_V1_ALL = API_V1 + "/**";
    public static final String OPENAPI_DOCS = "/v3/api-docs";
    public static final String INTERNAL_SETTINGS = "/internal/settings";

    public static final String API_KEYS = API_V1 + "/api-keys";
    public static final String AUTH = API_V1 + "/auth";
    public static final String ECOMMERCE_ADDRESSES = API_V1 + "/ecommerce/addresses";
    public static final String ECOMMERCE_BANNERS = API_V1 + "/ecommerce/banners";
    public static final String ECOMMERCE_BRANDS = API_V1 + "/ecommerce/brands";
    public static final String ECOMMERCE_CART_ITEMS = API_V1 + "/ecommerce/cart-items";
    public static final String ECOMMERCE_CARTS = API_V1 + "/ecommerce/carts";
    public static final String ECOMMERCE_CATEGORIES = API_V1 + "/ecommerce/categories";
    public static final String ECOMMERCE_CHECKOUT = API_V1 + "/ecommerce/checkout";
    public static final String ECOMMERCE_COUPONS = API_V1 + "/ecommerce/coupons";
    public static final String ECOMMERCE_DASHBOARD = API_V1 + "/ecommerce/dashboard";
    public static final String ECOMMERCE_ORDER_ITEMS = API_V1 + "/ecommerce/order-items";
    public static final String ECOMMERCE_ORDERS = API_V1 + "/ecommerce/orders";
    public static final String ECOMMERCE_PAYMENTS = API_V1 + "/ecommerce/payments";
    public static final String ECOMMERCE_PRODUCTS = API_V1 + "/ecommerce/products";
    public static final String ECOMMERCE_REVIEWS = API_V1 + "/ecommerce/reviews";
    public static final String ECOMMERCE_WISHLISTS = API_V1 + "/ecommerce/wishlists";
    public static final String FILES = API_V1 + "/files";
    public static final String MOVIE_ACTORS = API_V1 + "/movie/actors";
    public static final String MOVIE_BANNERS = API_V1 + "/movie/banners";
    public static final String MOVIE_COMMENTS = API_V1 + "/movie/comments";
    public static final String MOVIE_CONTINUE_WATCHING = API_V1 + "/movie/continue-watching";
    public static final String MOVIE_COUNTRIES = API_V1 + "/movie/countries";
    public static final String MOVIE_DASHBOARD = API_V1 + "/movie/dashboard";
    public static final String MOVIE_DIRECTORS = API_V1 + "/movie/directors";
    public static final String MOVIE_FAVORITES = API_V1 + "/movie/favorites";
    public static final String MOVIE_GENRES = API_V1 + "/movie/genres";
    public static final String MOVIE_HISTORIES = API_V1 + "/movie/histories";
    public static final String MOVIE_MOVIES = API_V1 + "/movie/movies";
    public static final String MOVIE_RATINGS = API_V1 + "/movie/ratings";
    public static final String MOVIE_REVIEWS = API_V1 + "/movie/reviews";
    public static final String MOVIE_WATCHLISTS = API_V1 + "/movie/watchlists";
    public static final String RANDOM = API_V1 + "/random";
    public static final String ROLES = API_V1 + "/roles";
    public static final String SANDBOX = API_V1 + "/sandbox";
    public static final String USERS = API_V1 + "/users";

    /** Resource Storage routes this API calls as a client. */
    public static final String STORAGE_UPLOAD = API_V1 + "/media/upload";
    public static final String STORAGE_DELETE = API_V1 + "/media/{uuid}";

    private ApiPaths() {}
}
