package com.resourcestorage.features.storage.models;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.LinkedHashMap;
import java.util.Map;

/** Saves FileAsset.variants as a JSON string in a plain text column. */
@Converter
public class FileVariantsConverter implements AttributeConverter<Map<String, FileVariant>, String> {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<LinkedHashMap<String, FileVariant>> TYPE =
            new TypeReference<>() {};

    @Override
    public String convertToDatabaseColumn(Map<String, FileVariant> variants) {
        try {
            return JSON.writeValueAsString(variants == null ? Map.of() : variants);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Cannot write image variants as JSON", error);
        }
    }

    @Override
    public Map<String, FileVariant> convertToEntityAttribute(String json) {
        try {
            return json == null || json.isBlank() ? new LinkedHashMap<>() : JSON.readValue(json, TYPE);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Cannot read image variants JSON", error);
        }
    }
}
