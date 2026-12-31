package com.shadowtools.free.shared.domain;

import com.shadowtools.free.shared.enums.ResourceConstraint;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
public @interface Resource {
    String value();

    int protectedIdsThrough() default 0;

    ResourceConstraint[] constraints() default {};
}
