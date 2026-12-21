package com.shadowtools.free.shared.domain;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public abstract class BaseEntity {
    private Long id;
    private String name;
    private String status;
    private String description;
    private String createdAt;
    private String updatedAt;
}
