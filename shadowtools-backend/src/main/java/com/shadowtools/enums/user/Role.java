package com.shadowtools.enums.user;

public enum Role {
    ADMIN, EDITOR, USER;

    public String authority() { return "ROLE_" + name(); }
}
