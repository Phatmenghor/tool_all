package com.resourcestorage.shared.constant;

public final class ApiPaths {
    public static final String MEDIA_API = "/api/v1/media";
    public static final String UPLOAD = MEDIA_API + "/upload";
    public static final String MULTI_UPLOAD = UPLOAD + "/multi";
    public static final String DELETE = MEDIA_API + "/{id}";
    public static final String MEDIA_API_ALL = MEDIA_API + "/**";

    public static final String MEDIA_FILES = "/media";
    public static final String MEDIA_FILES_ALL = MEDIA_FILES + "/**";
    public static final String MEDIA_FILE = MEDIA_FILES + "/{project}/{month}/{id}";

    public static final String ADMIN_PROJECTS = "/api/v1/admin/media/projects";
    public static final String ADMIN_ALL = "/api/v1/admin/**";

    public static final String ACTUATOR_HEALTH = "/actuator/health";
    public static final String ERROR = "/error";
    public static final String SWAGGER_UI = "/swagger-ui/**";
    public static final String SWAGGER_UI_HTML = "/swagger-ui.html";
    public static final String API_DOCS = "/v3/api-docs/**";
    public static final String ALL = "/**";

    private ApiPaths() {}
}
