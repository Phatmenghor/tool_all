package com.shadowtools.free.exception;

import java.util.Locale;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(ApiException.class)
    ResponseEntity<?> error(ApiException e){
        return ResponseEntity.status(e.getStatus()).body(Map.of("success",false,"code",e.getStatus(),"errorCode",e.getMessage(),
            "message",e.getMessage().replace('_',' ').toLowerCase(Locale.ROOT)));
    }
    @ExceptionHandler({IllegalArgumentException.class,MethodArgumentTypeMismatchException.class,
        HttpMessageNotReadableException.class,java.time.DateTimeException.class})
    ResponseEntity<?> invalid(){return error(new ApiException(400,"INVALID_INPUT"));}
}
