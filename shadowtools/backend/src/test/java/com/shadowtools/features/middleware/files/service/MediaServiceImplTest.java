package com.shadowtools.features.middleware.files.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.files.component.MediaStorageClient;
import com.shadowtools.features.middleware.files.component.MediaUrls;
import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import com.shadowtools.features.middleware.files.service.impl.MediaServiceImpl;
import com.shadowtools.features.middleware.files.component.MediaOwnership;
import com.shadowtools.security.SecurityUtils;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

class MediaServiceImplTest {
    private static final String ID = "0b0e5f0e-7d3f-4c61-9b52-5f1d4f0a9c11";
    private static final String PATH = "/media/shadowtools/2026-12/" + ID;

    private static final UUID OWNER = UUID.randomUUID();
    private final MediaOwnership ownership = mock(MediaOwnership.class);
    private MediaServiceImpl service;

    @BeforeEach
    void setUp() {
        AppProperties.Media media = new AppProperties.Media();
        AppProperties props = new AppProperties();
        props.setMedia(media);
        media.setProject("shadowtools");
        media.setPublicUrl("https://img.example.test");
        media.setMaxFileMb(1);
        MediaStorageClient fake =
                new MediaStorageClient() {
                    @Override
                    public String upload(String name, String type, byte[] content, String variants) {
                        return PATH;
                    }

                    @Override
                    public Map<String, String> uploadMulti(
                            String name, String type, byte[] content) {
                        return Map.of("sm", PATH + "?size=sm", "md", PATH + "?size=md", "o", PATH);
                    }

                    @Override
                    public void delete(UUID id) {
                        throw new AssertionError("Unexpected storage deletion");
                    }
                };
        SecurityUtils security = mock(SecurityUtils.class);
        when(security.currentUserId()).thenReturn(OWNER);
        service = new MediaServiceImpl(fake, new MediaUrls(props, ownership, security),
                ownership, security, props);
    }

    private static MockMultipartFile image(String name) {
        return new MockMultipartFile(
                "file", name, "image/png", HexFormat.of().parseHex("89504e470d0a1a0a"));
    }

    @Test
    void uploadReturnsTheRelativeLink() {
        MediaResponse r = service.upload(image("a/b.png"), "SMALL");

        assertThat(r.getUrl()).isEqualTo(PATH);
        assertThat(r.getUrls()).isNull();
        verify(ownership).record(UUID.fromString(ID), OWNER);
    }

    @Test
    void uploadMultiReturnsTheThreeSizes() {
        MediaResponse r = service.uploadMulti(image("a.png"));

        assertThat(r.getUrl()).isNull();
        assertThat(r.getUrls())
                .containsEntry("o", PATH)
                .containsEntry("sm", PATH + "?size=sm")
                .containsEntry("md", PATH + "?size=md");
        verify(ownership).record(UUID.fromString(ID), OWNER);
    }

    @Test
    void rejectsNonImagesEmptyAndOversized() {
        assertThatThrownBy(
                        () ->
                                service.upload(
                                        new MockMultipartFile(
                                                "file",
                                                "a.pdf",
                                                "application/pdf",
                                                new byte[] {1}), null))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(
                        () ->
                                service.upload(
                                        new MockMultipartFile(
                                                "file", "a.png", "image/png", new byte[0]), null))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(
                        () ->
                                service.upload(
                                        new MockMultipartFile(
                                                "file",
                                                "a.png",
                                                "image/png",
                                                new byte[1024 * 1024 + 1]), null))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));
    }

    @Test
    void rejectsUnsupportedSignaturesAndMismatchedImageTypes() throws java.io.IOException {
        MockMultipartFile unknownBytes =
                new MockMultipartFile("file", "a.png", "image/png", new byte[] {1, 2, 3});
        MockMultipartFile mismatchedType =
                new MockMultipartFile("file", "a.jpg", "image/jpeg", image("a.png").getBytes());

        assertThatThrownBy(() -> service.upload(unknownBytes, null))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo("FILE_NOT_IMAGE"));
        assertThatThrownBy(() -> service.uploadMulti(mismatchedType))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo("FILE_NOT_IMAGE"));
    }

}
