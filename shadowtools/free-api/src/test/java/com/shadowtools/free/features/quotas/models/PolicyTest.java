package com.shadowtools.free.features.quotas.models;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PolicyTest {

    @Test
    void modulesWithASwitchFollowIt() {
        Policy policy = new Policy();
        policy.setEcommerce(true);
        policy.setMovie(false);

        assertThat(policy.isEnabled("ecommerce")).isTrue();
        assertThat(policy.isEnabled("movie")).isFalse();
    }

    @Test
    void modulesWithoutASwitchAreAlwaysOn() {
        assertThat(new Policy().isEnabled("auth")).isTrue();
        assertThat(new Policy().isEnabled("sandbox")).isTrue();
    }
}
