package com.shadowtools.features.middleware.files.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.middleware.files.component.MediaStorageClient;
import com.shadowtools.features.middleware.files.component.MediaUrls;
import com.shadowtools.features.middleware.files.dto.response.MediaResponse;
import com.shadowtools.features.middleware.files.service.impl.MediaServiceImpl;
import com.shadowtools.features.auth.repository.UserRepository;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

class MediaServiceImplTest {
    private static final String ID = "0b0e5f0e-7d3f-4c61-9b52-5f1d4f0a9c11";
    private static final String PATH = "/media/shadowtools/2026-12/" + ID;

    private final List<UUID> deleted = new ArrayList<>();
    private boolean failDelete;
    private boolean inUse;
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
                        if (failDelete) throw BusinessException.badGateway("down", "X");
                        deleted.add(id);
                    }
                };
        UserRepository users =
                (UserRepository)
                        Proxy.newProxyInstance(
                                UserRepository.class.getClassLoader(),
                                new Class<?>[] {UserRepository.class},
                                (proxy, method, args) ->
                                        method.getName().startsWith("existsByAvatarUrl")
                                                ? inUse
                                                : null);
        service = new MediaServiceImpl(fake, new MediaUrls(props), users, props);
    }

    private static MockMultipartFile image(String name) {
        return new MockMultipartFile("file", name, "image/png", new byte[] {1, 2, 3});
    }

    @Test
    void uploadReturnsTheRelativeLink() {
        MediaResponse r = service.upload(image("a/b.png"), "SMALL");

        assertThat(r.getUrl()).isEqualTo(PATH);
        assertThat(r.getUrls()).isNull();
    }

    @Test
    void uploadMultiReturnsTheThreeSizes() {
        MediaResponse r = service.uploadMulti(image("a.png"));

        assertThat(r.getUrl()).isNull();
        assertThat(r.getUrls())
                .containsEntry("o", PATH)
                .containsEntry("sm", PATH + "?size=sm")
                .containsEntry("md", PATH + "?size=md");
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
    void deleteRefusesAnImageAnAccountStillUses() {
        inUse = true;
        assertThatThrownBy(() -> service.delete(UUID.fromString(ID)))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT));
        assertThat(deleted).isEmpty();
    }

    @Test
    void deleteRemovesAnUnusedImage() {
        service.delete(UUID.fromString(ID));
        assertThat(deleted).containsExactly(UUID.fromString(ID));
    }

    @Test
    void deleteReplacedRemovesOnlyChangedOwnImages() {
        service.deleteReplaced(PATH, PATH);
        service.deleteReplaced("https://lh3.google.com/a.jpg", null);
        assertThat(deleted).isEmpty();

        service.deleteReplaced(PATH, null);
        assertThat(deleted).containsExactly(UUID.fromString(ID));
    }

    @Test
    void deleteReplacedNeverThrows() {
        failDelete = true;
        service.deleteReplaced(PATH, null);
    }
}
