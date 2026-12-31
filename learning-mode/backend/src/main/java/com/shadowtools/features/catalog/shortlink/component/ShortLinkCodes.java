package com.shadowtools.features.catalog.shortlink.component;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Set;
import java.util.regex.Pattern;

/** Code and token rules for short links. */
public final class ShortLinkCodes {

    public static final Pattern ALIAS = Pattern.compile("[a-z0-9_-]{3,32}");

    /** Words that would collide with site routes or look official. */
    public static final Set<String> RESERVED =
            Set.of(
                    "api", "admin", "alias", "app", "assets", "auth", "blog", "dashboard", "docs",
                    "favicon", "health", "help", "login", "logout", "manage", "next", "null", "privacy",
                    "public", "register", "resolve", "robots", "root", "s", "settings", "short",
                    "sitemap", "static", "status", "support", "terms", "tools", "undefined", "www");

    private static final String ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private ShortLinkCodes() {}

    public static String randomCode() {
        StringBuilder sb = new StringBuilder(7);
        for (int i = 0; i < 7; i++) sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        return sb.toString();
    }

    public static String newManageToken() {
        byte[] b = new byte[32];
        RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    /** SHA-256 hex; the token has 256 bits of entropy, so a fast hash is enough. */
    public static String sha256(String text) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(text.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(java.nio.charset.StandardCharsets.UTF_8), b.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
}
