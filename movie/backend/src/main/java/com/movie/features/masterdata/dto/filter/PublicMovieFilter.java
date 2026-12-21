package com.movie.features.masterdata.dto.filter;

/** Public movie list with the configured catalog page size when omitted. */
public class PublicMovieFilter extends MovieFilter {
    public PublicMovieFilter() {
        setPageSize(null);
    }
}
