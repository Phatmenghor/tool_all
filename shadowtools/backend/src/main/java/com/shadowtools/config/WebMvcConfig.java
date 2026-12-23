package com.shadowtools.config;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.deser.std.StdScalarDeserializer;
import com.fasterxml.jackson.databind.deser.std.StringDeserializer;
import com.fasterxml.jackson.databind.module.SimpleModule;
import java.beans.PropertyEditorSupport;
import java.io.IOException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Global Spring MVC and Jackson configuration that trims incoming request strings. */
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    /** Trims query, path and form strings globally via {@code @InitBinder}. */
    @RestControllerAdvice
    static class GlobalInitBinder {

        @InitBinder
        public void initBinder(WebDataBinder binder) {
            binder.registerCustomEditor(
                    String.class,
                    new PropertyEditorSupport() {
                        @Override
                        public void setAsText(String text) {
                            if (text == null) {
                                setValue(null);
                                return;
                            }
                            String trimmed = text.strip();
                            setValue(trimmed.isEmpty() ? null : trimmed);
                        }
                    });
        }
    }

    /** Trims JSON request-body string fields globally via Jackson. */
    @Bean
    SimpleModule stringTrimmingModule() {
        var module = new SimpleModule();
        module.addDeserializer(String.class, new TrimmingStringDeserializer());
        return module;
    }

    private static final class TrimmingStringDeserializer extends StdScalarDeserializer<String> {
        private static final long serialVersionUID = 1L;

        private TrimmingStringDeserializer() {
            super(String.class);
        }

        @Override
        public String deserialize(JsonParser parser, DeserializationContext context)
                throws IOException {
            String value = StringDeserializer.instance.deserialize(parser, context);
            return value == null ? null : value.strip();
        }
    }
}
