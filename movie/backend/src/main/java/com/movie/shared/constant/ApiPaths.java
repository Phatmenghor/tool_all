package com.movie.shared.constant;

/** Route paths of the HTTP API; controllers, security rules and filters all read from here. */
public final class ApiPaths {
    public static final String API = "/api";
    public static final String API_PREFIX = API + "/";
    public static final String V1 = API + "/v1";
    public static final String ERROR = "/error";
    public static final String MEDIA_ANY = "/media/**";

    public static final String ALL = "/all";
    public static final String ID = "/{id}";
    public static final String ANY = "/**";

    public static final String AUTH = V1 + "/auth";
    public static final String LOGIN = "/login";
    public static final String REFRESH = "/refresh";
    public static final String LOGOUT = "/logout";

    public static final String USERS = V1 + "/users";
    public static final String PROFILE = "/profile";
    public static final String CHANGE_PASSWORD = "/change-password";

    public static final String COMMENTS = V1 + "/comments";
    public static final String MOVIES_SEGMENT = "/movies";
    public static final String MOVIES = V1 + MOVIES_SEGMENT;
    public static final String CATEGORIES_SEGMENT = "/categories";
    public static final String CATEGORIES = V1 + CATEGORIES_SEGMENT;
    public static final String MOVIE_TYPES_SEGMENT = "/movie-types";
    public static final String MOVIE_TYPES = V1 + MOVIE_TYPES_SEGMENT;
    public static final String GROUPS_SEGMENT = "/groups";
    public static final String GROUPS = V1 + GROUPS_SEGMENT;
    public static final String HOME = "/home";
    public static final String MOVIES_ALL = MOVIES + ALL;
    public static final String MOVIES_HOME = MOVIES + HOME;
    public static final String CATEGORIES_ALL = CATEGORIES + ALL;
    public static final String MOVIE_TYPES_ALL = MOVIE_TYPES + ALL;
    public static final String GROUPS_ALL = GROUPS + ALL;
    public static final String COMMENTS_ALL = COMMENTS + ALL;

    public static final String FILES = V1 + "/files";
    public static final String UPLOAD = "/upload";
    public static final String UPLOAD_MULTI = UPLOAD + "/multi";

    public static final String ADMIN = V1 + "/admin";
    public static final String ADMIN_USERS = ADMIN + "/users";
    public static final String ADMIN_ROLES = ADMIN + "/roles";
    public static final String ADMIN_PROVIDERS = ADMIN + "/providers";
    public static final String ADMIN_MOVIES = ADMIN + "/movies";
    public static final String ADMIN_COMMENTS = ADMIN + "/comments";
    public static final String ADMIN_CATEGORIES = ADMIN + "/categories";
    public static final String ADMIN_MOVIE_TYPES = ADMIN + "/movie-types";
    public static final String ADMIN_GROUPS = ADMIN + "/groups";
    public static final String ADMIN_VIDEOS = ADMIN + "/videos";
    public static final String RESET_PASSWORD = ID + "/reset-password";
    public static final String HEALTH = "/health";
    public static final String PROVIDER_TEST = ID + "/test";
    public static final String PREVIEW = "/preview";

    /** Resource Storage service routes called by this backend. */
    public static final String STORAGE_UPLOAD = V1 + "/media/upload";
    public static final String STORAGE_UPLOAD_MULTI = STORAGE_UPLOAD + "/multi";
    public static final String STORAGE_ASSET = V1 + "/media/{id}";

    /** Paths opened without authentication. */
    public static final String[] DOCS = {
        ERROR, "/actuator/health", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html"
    };

    private ApiPaths() {}

    /** True for the API root and everything below it. */
    public static boolean isApi(String path) {
        return path.equals(API) || path.startsWith(API_PREFIX);
    }
}
