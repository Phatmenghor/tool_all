package com.shadowtools.free.features.media.dto.request;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RandomMediaQuery {
    private Integer width;
    private Integer height;
    private int count = 1;
    private Integer seed;
}
