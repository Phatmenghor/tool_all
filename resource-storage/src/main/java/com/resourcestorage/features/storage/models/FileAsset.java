package com.resourcestorage.features.storage.models;

import com.resourcestorage.shared.domain.BaseUUIDEntity;
import com.resourcestorage.shared.enums.ImageSize;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Converter;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import org.hibernate.annotations.DynamicUpdate;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Getter
@Setter
@Entity
@DynamicUpdate
@Table(name = "file_assets")
public class FileAsset extends BaseUUIDEntity {

    private String project;
    private String filename;
    private String path;

    /** Size in bytes of the main image (the one served by default). */
    @Column(name = "decoded_bytes")
    private long bytes;

    /**
     * Every stored size as JSON, keyed by short size name: {"sm": {...}, "md": {...}, "o": {...}}. A single-size upload has one entry; a batch upload has all three.
     */
    @Convert(converter = FileAsset.VariantsConverter.class)
    @Column(name = "variants", columnDefinition = "text", nullable = false)
    private Map<String, Variant> variants = new LinkedHashMap<>();

    public Optional<Variant> variant(ImageSize size) {
        return Optional.ofNullable(variants.get(size.code()));
    }

    /** The default image: medium, or small when that is the only size. */
    public ImageSize mainSize() {
        return variants.containsKey(ImageSize.MEDIUM.code()) ? ImageSize.MEDIUM : ImageSize.SMALL;
    }

    /** One stored size of an image. Saved inside {@code variants} as JSON. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class Variant {
        private long bytes;
        private String contentType;

        /** Disk location. Null when the image bytes are kept in the database (file_asset_data). */
        private String fileKey;
    }

    /** Saves {@code variants} as a JSON string in a plain text column. */
    @Converter
    public static class VariantsConverter
            implements AttributeConverter<Map<String, Variant>, String> {

        private static final ObjectMapper JSON = new ObjectMapper();
        private static final TypeReference<LinkedHashMap<String, Variant>> TYPE =
                new TypeReference<>() {};

        @Override
        public String convertToDatabaseColumn(Map<String, Variant> variants) {
            try {
                return JSON.writeValueAsString(variants == null ? Map.of() : variants);
            } catch (JsonProcessingException error) {
                throw new IllegalStateException("Cannot write image variants as JSON", error);
            }
        }

        @Override
        public Map<String, Variant> convertToEntityAttribute(String json) {
            try {
                return json == null || json.isBlank()
                        ? new LinkedHashMap<>()
                        : JSON.readValue(json, TYPE);
            } catch (JsonProcessingException error) {
                throw new IllegalStateException("Cannot read image variants JSON", error);
            }
        }
    }
}
