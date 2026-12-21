package com.shadowtools.free.shared.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.http.ResponseEntity;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ApiResponse<T> {
    private boolean success;
    private int code;
    private String message;
    private T data;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Integer total;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private PaginationResponse pagination;

    public static <T> ResponseEntity<ApiResponse<T>> ok(T data, int code) {
        return ResponseEntity.status(code)
                .body(
                        new ApiResponse<>(
                                true, code, code == 201 ? "Created" : "Success", data, null, null));
    }
}
