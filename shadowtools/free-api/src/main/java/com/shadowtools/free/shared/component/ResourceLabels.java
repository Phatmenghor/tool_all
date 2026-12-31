package com.shadowtools.free.shared.component;

import java.util.Locale;

/** Turns a resource path such as {@code ecommerce/cart-items} into words for messages. */
public final class ResourceLabels {

    private ResourceLabels() {}

    /** "Cart items" for {@code ecommerce/cart-items}. */
    public static String plural(String resource) {
        String last = resource.substring(resource.lastIndexOf('/') + 1).replace('-', ' ');
        return capitalise(last);
    }

    /** "Cart item" for {@code ecommerce/cart-items}; handles the few irregular endings. */
    public static String singular(String resource) {
        String words = plural(resource).toLowerCase(Locale.ROOT);
        String one;
        if (words.endsWith("ies")) one = words.substring(0, words.length() - 3) + "y";
        else if (words.endsWith("ses")) one = words.substring(0, words.length() - 2);
        else if (words.endsWith("s")) one = words.substring(0, words.length() - 1);
        else one = words;
        return capitalise(one);
    }

    private static String capitalise(String text) {
        return text.isEmpty() ? text : text.substring(0, 1).toUpperCase(Locale.ROOT) + text.substring(1);
    }
}
