package com.shadowtools.free.shared.enums;

import com.fasterxml.jackson.databind.node.ObjectNode;
import static com.shadowtools.free.exception.ApiException.require;

public enum ResourceConstraint {
    PRODUCT {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(
                    row.has("name")
                            && row.path("price").asDouble() > 0
                            && row.path("stock").isInt()
                            && row.path("stock").asInt() >= 0,
                    400,
                    "INVALID_PRODUCT");
        }
    },
    MOVIE {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(row.has("title"), 400, "TITLE_REQUIRED");
        }
    },
    ITEM {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(
                    row.path("quantity").isInt() && row.path("quantity").asInt() > 0,
                    400,
                    "INVALID_QUANTITY");
        }
    },
    TOTAL {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(row.path("total").asDouble() > 0, 400, "INVALID_TOTAL");
        }
    },
    RATING {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(
                    (!row.has("rating") && !path.endsWith("ratings"))
                            || (row.path("rating").asDouble() >= 1
                                    && row.path("rating").asDouble() <= 5),
                    400,
                    "INVALID_RATING");
        }
    },
    ADMIN {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(
                    id != 1
                            || (row.path("roleId").asLong() == 1
                                    && row.path("status").asText().equals("ACTIVE")),
                    409,
                    "LAST_ADMIN");
        }
    },
    ROLE {
        @Override
        public void validate(String path, long id, ObjectNode row, ObjectNode old) {
            require(
                    id == 0
                            || id > 2
                            || (row.path("code").equals(old.path("code"))
                                    && row.path("status").asText().equals("ACTIVE")),
                    409,
                    "PROTECTED_ROLE");
        }
    };

    public abstract void validate(String path, long id, ObjectNode row, ObjectNode old);
}
