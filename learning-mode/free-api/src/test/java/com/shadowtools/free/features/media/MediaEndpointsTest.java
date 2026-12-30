package com.shadowtools.free.features.media;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.constant.TimeConstants;
import com.shadowtools.free.features.media.component.ResourceStorageClient;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Media endpoints against H2 with Resource Storage replaced by a mock. */
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:media;MODE=PostgreSQL")
@ActiveProfiles("test")
@AutoConfigureMockMvc
class MediaEndpointsTest {
    static final String STORED = "/media/shadowtools/2026-12/abc";
    static final String PUBLIC = "https://cdn.example.com" + STORED + "?size=o";
    static final String HEADER = "X-API-Key";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @MockitoBean ResourceStorageClient storage;
    String key;

    @BeforeEach
    void setUp() {
        key = "media-key-" + System.nanoTime();
        long now = System.currentTimeMillis();
        db.update(
                "insert into"
                    + " boxes(owner_id,digest,suffix,label,description,state,created_at,expires)"
                    + " values(?,?,?,?,?,?,?,?)",
                "owner",
                DigestHasher.hash(key),
                "tail",
                "box",
                "",
                "ACTIVE",
                now,
                now + 30 * TimeConstants.DAY);
        when(storage.upload(any(), anyString())).thenReturn(STORED);
        when(storage.publicUrl(STORED, "o")).thenReturn(PUBLIC);
    }

    static byte[] png() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(40, 40, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
    }

    ResultActions upload() throws Exception {
        return mvc.perform(
                multipart("/api/v1/files/upload")
                        .file(new MockMultipartFile("file", "a.png", "image/png", png()))
                        .header(HEADER, key));
    }

    long uploadedId() throws Exception {
        var body = upload().andReturn().getResponse().getContentAsString();
        return new ObjectMapper()
                .readTree(body)
                .path("data")
                .path("id")
                .asLong();
    }

    @Test
    void uploadStoresInResourceStorageAndReturnsPublicUrl() throws Exception {
        upload().andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.url").value(PUBLIC))
                .andExpect(jsonPath("$.data.type").value("image/png"));
        verify(storage).upload(any(), anyString());
        assertThat(
                        db.queryForObject(
                                "select count(*) from uploads where media_url is not null"
                                        + " and box_id=(select id from boxes where digest=?)",
                                Integer.class,
                                DigestHasher.hash(key)))
                .isEqualTo(1);
    }

    @Test
    void uploadWithoutKeyIsUnauthorized() throws Exception {
        mvc.perform(
                        multipart("/api/v1/files/upload")
                                .file(new MockMultipartFile("file", "a.png", "image/png", png())))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.errorCode").value("API_KEY_REQUIRED"));
    }

    @Test
    void uploadOfNonImageIsRejected() throws Exception {
        mvc.perform(
                        multipart("/api/v1/files/upload")
                                .file(
                                        new MockMultipartFile(
                                                "file", "a.txt", "text/plain", "hi".getBytes()))
                                .header(HEADER, key))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.errorCode").value("IMAGE_REQUIRED"));
    }

    @Test
    void storageOutageIsServiceUnavailable() throws Exception {
        when(storage.upload(any(), anyString()))
                .thenThrow(new ApiException(503, "STORAGE_UNAVAILABLE"));
        upload().andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.errorCode").value("STORAGE_UNAVAILABLE"));
    }

    @Test
    void downloadRedirectsToPublicUrl() throws Exception {
        long id = uploadedId();
        mvc.perform(get("/api/v1/files/" + id + "/download").header(HEADER, key))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", PUBLIC));
    }

    @Test
    void downloadOfUnknownFileIsNotFound() throws Exception {
        mvc.perform(get("/api/v1/files/99/download").header(HEADER, key))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("NOT_FOUND"));
    }

    @Test
    void listAndGetExposePublicUrl() throws Exception {
        long id = uploadedId();
        mvc.perform(get("/api/v1/files/all").header(HEADER, key))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].url").value(PUBLIC));
        mvc.perform(get("/api/v1/files/" + id).header(HEADER, key))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.url").value(PUBLIC));
    }

    @Test
    void deleteRemovesStoredFileThenRowAndIsNotRepeatable() throws Exception {
        long id = uploadedId();
        mvc.perform(delete("/api/v1/files/" + id).header(HEADER, key)).andExpect(status().isOk());
        verify(storage).delete(eq(STORED));
        mvc.perform(delete("/api/v1/files/" + id).header(HEADER, key))
                .andExpect(status().isNotFound());
    }

    @Test
    void storageFailureOnDeleteKeepsTheRow() throws Exception {
        long id = uploadedId();
        doThrow(new ApiException(502, "STORAGE_ERROR"))
                .when(storage)
                .delete(STORED);
        mvc.perform(delete("/api/v1/files/" + id).header(HEADER, key))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.errorCode").value("STORAGE_ERROR"));
        mvc.perform(get("/api/v1/files/" + id).header(HEADER, key)).andExpect(status().isOk());
    }

    @Test
    void randomImageIsPngAndValidatesDimensions() throws Exception {
        mvc.perform(get("/api/v1/random/avatar").param("seed", "1"))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));
        mvc.perform(get("/api/v1/random/image").param("width", "5"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors[0].field").value("width"));
    }

    @Test
    void randomVideoIsWebm() throws Exception {
        mvc.perform(get("/api/v1/random/video"))
                .andExpect(status().isOk())
                .andExpect(content().contentType("video/webm"));
    }
}
