package com.movie.features.masterdata.models;

import com.movie.shared.domain.BaseUUIDEntity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "movies")
public class Movie extends BaseUUIDEntity {
    private String title;

    @Column(precision = 3, scale = 1)
    private BigDecimal rating;

    @Column(length = 255)
    private String thumbnailUrl;

    @Column(length = 20)
    private String provider;

    @Column(columnDefinition = "text")
    private String videoUrl;

    @Column(columnDefinition = "text")
    private String embedUrl;

    @Column(length = 100)
    private String externalVideoId;

    private Integer durationSeconds;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Category category;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "movie_type_id")
    private MovieType movieType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id")
    private MovieGroup group;
}
