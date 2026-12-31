package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import jakarta.servlet.MultipartConfigElement;
import java.util.Base64;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.web.ServerProperties;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;

/** Avatar URLs are stored as relative /media paths and exposed as full public URLs. */
class MediaApiTest extends AbstractApiTest {
    private static final String PATH =
            "/media/shadowtools/2026-12/0b0e5f0e-7d3f-4c61-9b52-5f1d4f0a9c11";
    private static final byte[] PNG =
            Base64.getDecoder()
                    .decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jPioAAAAASUVORK5CYII=");

    @Autowired private MultipartConfigElement multipartConfig;
    @Autowired private ServerProperties serverProperties;

    @Test
    void servletMultipartLimitsMatchTheImageBudget() {
        assertThat(multipartConfig.getMaxFileSize()).isEqualTo(5L * 1024 * 1024);
        assertThat(multipartConfig.getMaxRequestSize()).isEqualTo(6L * 1024 * 1024);
        assertThat(serverProperties.getTomcat().getMaxPartCount()).isEqualTo(8);
    }

    @Test
    void profileStoresRelativeAvatarAndReturnsPublicUrl() throws Exception {
        Map<String, String> u = newUser();
        own(u);
        JsonNode data =
                body(mvc.perform(
                                        bearer(put("/api/v1/users/profile"), u.get("token"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"avatarUrl\":\"https://img.example.test"
                                                                + PATH
                                                                + "?size=sm\"}"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(data.path("avatarUrl").asText()).isEqualTo("https://img.example.test" + PATH);
    }

    @Test
    void profileRejectsForeignImagePaths() throws Exception {
        Map<String, String> u = newUser();
        mvc.perform(
                        bearer(put("/api/v1/users/profile"), u.get("token"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"avatarUrl\":\"/api/v1/public/files/abc\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void uploadNeedsLoginAndRejectsNonImages() throws Exception {
        mvc.perform(
                        multipart("/api/v1/files/upload/multi")
                                .file(
                                        new MockMultipartFile(
                                                "file", "a.png", "image/png", new byte[] {1})))
                .andExpect(status().isUnauthorized());
        Map<String, String> u = newUser();
        mvc.perform(
                        bearer(multipart("/api/v1/files/upload/multi"), u.get("token"))
                                .file(
                                        new MockMultipartFile(
                                                "file",
                                                "a.pdf",
                                                "application/pdf",
                                                new byte[] {1})))
                .andExpect(status().isBadRequest());
    }

    @Test
    void uploadMultiNeedsLoginAndReportsStorageOutageAs503() throws Exception {
        MockMultipartFile png = new MockMultipartFile("file", "a.png", "image/png", PNG);
        mvc.perform(multipart("/api/v1/files/upload/multi").file(png))
                .andExpect(status().isUnauthorized());
        Map<String, String> u = newUser();
        mvc.perform(bearer(multipart("/api/v1/files/upload/multi"), u.get("token")))
                .andExpect(status().isBadRequest());
        // the test profile points the storage at a closed port
        mvc.perform(bearer(multipart("/api/v1/files/upload/multi"), u.get("token")).file(png))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void deleteNeedsLoginAndRefusesAnImageStillUsedAsAvatarOrCover() throws Exception {
        String id = PATH.substring(PATH.lastIndexOf('/') + 1);
        mvc.perform(delete("/api/v1/files/" + id)).andExpect(status().isUnauthorized());
        Map<String, String> u = newUser();
        own(u);
        mvc.perform(
                        bearer(put("/api/v1/users/profile"), u.get("token"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"coverUrl\":\"" + PATH + "\"}"))
                .andExpect(status().isOk());
        mvc.perform(bearer(delete("/api/v1/files/" + id), u.get("token")))
                .andExpect(status().isConflict());
    }

    /** Records the user as the uploader of the test image, as a real upload would. */
    private void own(Map<String, String> user) {
        String id = PATH.substring(PATH.lastIndexOf('/') + 1);
        jdbc.update("DELETE FROM media_ownership WHERE image_id = ?", java.util.UUID.fromString(id));
        jdbc.update(
                "INSERT INTO media_ownership (image_id, user_id) SELECT ?, id FROM users WHERE email = ?",
                java.util.UUID.fromString(id),
                user.get("email"));
    }
}
