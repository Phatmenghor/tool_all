package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.models.FileAsset;
import com.resourcestorage.features.storage.models.FileAsset.Variant;
import com.resourcestorage.shared.enums.ImageSize;

import org.junit.jupiter.api.Test;
import org.mapstruct.factory.Mappers;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

class FileAssetTest {
    private final FileAsset.VariantsConverter converter = new FileAsset.VariantsConverter();
    private final StorageMapper mapper = Mappers.getMapper(StorageMapper.class);

    @Test
    void mainSizeIsMediumWhenPresent() {
        var asset = asset("md", "sm", "o");

        assertEquals(ImageSize.MEDIUM, asset.mainSize());
        assertEquals(200, asset.mainBytes());
        assertTrue(asset.multiSize());
    }

    @Test
    void mainSizeIsSmallWhenItIsTheOnlySize() {
        var asset = asset("sm");

        assertEquals(ImageSize.SMALL, asset.mainSize());
        assertEquals(100, asset.mainBytes());
        assertFalse(asset.multiSize());
    }

    @Test
    void variantLookupIsEmptyForMissingSizes() {
        var asset = asset("sm");

        assertTrue(asset.variant(ImageSize.SMALL).isPresent());
        assertTrue(asset.variant(ImageSize.ORIGINAL).isEmpty());
    }

    @Test
    void mainBytesIsZeroWithoutVariants() {
        assertEquals(0, new FileAsset().mainBytes());
    }

    @Test
    void variantsSurviveAJsonRoundTripAndKeepTheirOrder() {
        var asset = asset("sm", "md", "o");

        var restored =
                converter.convertToEntityAttribute(
                        converter.convertToDatabaseColumn(asset.getVariants()));

        assertEquals(asset.getVariants(), restored);
        assertEquals(
                asset.getVariants().keySet().stream().toList(),
                restored.keySet().stream().toList());
    }

    @Test
    void emptyDatabaseValueMeansNoVariants() {
        assertTrue(converter.convertToEntityAttribute(null).isEmpty());
        assertTrue(converter.convertToEntityAttribute("  ").isEmpty());
        assertEquals("{}", converter.convertToDatabaseColumn(null));
    }

    @Test
    void omitsTheFileKeyWhenBytesLiveInTheDatabase() {
        String json =
                converter.convertToDatabaseColumn(Map.of("sm", new Variant(1, "image/jpeg", null)));

        assertFalse(json.contains("fileKey"));
    }

    @Test
    void brokenJsonIsAnError() {
        assertThrows(
                IllegalStateException.class, () -> converter.convertToEntityAttribute("{oops"));
    }

    @Test
    void singleSizeUploadExposesOneUrl() {
        var asset = asset("md");

        var response = mapper.toUpload(asset, false);

        assertEquals("/media/movie/2026-12/x", response.getUrl());
        assertNull(response.getUrls());
    }

    @Test
    void multiSizeUploadExposesALinkPerSize() {
        var response = mapper.toUpload(asset("sm", "md", "o"), true);

        assertNull(response.getUrl());
        assertEquals(
                Map.of(
                        "sm", "/media/movie/2026-12/x?size=sm",
                        "md", "/media/movie/2026-12/x?size=md",
                        "o", "/media/movie/2026-12/x?size=o"),
                response.getUrls());
    }

    @Test
    void assetResponseCarriesTheMainImageSize() {
        var asset = asset("sm", "md");
        asset.setFilename("poster.png");

        var response = mapper.toResponse(asset);

        assertEquals(asset.getId(), response.getId());
        assertEquals("movie", response.getProject());
        assertEquals("poster.png", response.getFilename());
        assertEquals(200, response.getBytes());
        assertEquals(asset.getCreatedAt(), response.getModified());
    }

    private static FileAsset asset(String... sizes) {
        var variants = new LinkedHashMap<String, Variant>();
        for (String size : sizes) {
            variants.put(size, new Variant(size.equals("md") ? 200 : 100, "image/jpeg", null));
        }
        var asset = new FileAsset();
        asset.setId(UUID.randomUUID());
        asset.setCreatedAt(Instant.parse("2026-12-01T00:00:00Z"));
        asset.setProject("movie");
        asset.setPath("/media/movie/2026-12/x");
        asset.setVariants(variants);
        return asset;
    }
}
