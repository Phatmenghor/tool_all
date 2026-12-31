package com.shadowtools.features.platform.middleware.files;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.features.platform.middleware.files.component.MediaStorageClient;
import com.shadowtools.support.AbstractApiTest;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

class MediaOwnershipApiTest extends AbstractApiTest {

    private static final String PROFILE = "/api/v1/users/profile";
    private static final String FILES = "/api/v1/files";
    private static final String PUBLIC_BASE = "https://img.example.test";

    @MockitoBean private MediaStorageClient storage;
    @Autowired private PlatformTransactionManager transactions;

    @Test
    void onlyTheUploaderCanAttachOrDeleteAnUpload() throws Exception {
        String owner = newUser().get("token");
        String other = newUser().get("token");
        UUID id = UUID.randomUUID();
        String path = upload(owner, id);

        mvc.perform(bearer(delete(FILES + "/{id}", id), other))
                .andExpect(status().isNotFound());
        profile(other, Map.of("avatarUrl", path)).andExpect(status().isNotFound());
        profile(other, Map.of("coverUrl", PUBLIC_BASE + path + "?size=sm"))
                .andExpect(status().isNotFound());
        profile(other, Map.of("coverUrl", "https://alias.example.test" + path))
                .andExpect(status().isNotFound());
        verify(storage, never()).delete(id);

        mvc.perform(bearer(delete(FILES + "/{id}", id), owner)).andExpect(status().isOk());
        verify(storage).delete(id);
        profile(owner, Map.of("avatarUrl", path)).andExpect(status().isNotFound());
    }

    @Test
    void replacementCleansUpOnlyAfterTheLastProfileReferenceIsGone() throws Exception {
        String owner = newUser().get("token");
        UUID id = UUID.randomUUID();
        String path = upload(owner, id);

        profile(owner, Map.of("avatarUrl", path, "coverUrl", PUBLIC_BASE + path + "?size=sm"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.avatarUrl").value(PUBLIC_BASE + path));
        mvc.perform(bearer(delete(FILES + "/{id}", id), owner))
                .andExpect(status().isConflict());

        profile(owner, Map.of("avatarUrl", "https://example.test/external.png"))
                .andExpect(status().isOk());
        verify(storage, never()).delete(id);

        profile(owner, Map.of("coverUrl", "")).andExpect(status().isOk());
        verify(storage).delete(id);
    }

    @Test
    void legacyReferencesStillRenderAndCanBeReplacedSafely() throws Exception {
        Map<String, String> user = newUser();
        String token = user.get("token");
        UUID id = UUID.randomUUID();
        String path = "/media/shadowtools/2026-12/" + id;
        jdbc.update("UPDATE users SET avatar_url = ? WHERE id = ?", path,
                UUID.fromString(user.get("id")));

        mvc.perform(bearer(get(PROFILE), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.avatarUrl").value(PUBLIC_BASE + path));
        mvc.perform(bearer(delete(FILES + "/{id}", id), token)).andExpect(status().isNotFound());
        profile(token, Map.of("avatarUrl", "")).andExpect(status().isOk());
        verify(storage, never()).delete(id);
    }

    @Test
    void aRolledBackProfileUpdateKeepsThePreviousUpload() throws Exception {
        String token = newUser().get("token");
        UUID id = UUID.randomUUID();
        String path = upload(token, id);
        profile(token, Map.of("avatarUrl", path)).andExpect(status().isOk());

        new TransactionTemplate(transactions).executeWithoutResult(transaction -> {
            assertDoesNotThrow(() ->
                    profile(token, Map.of("avatarUrl", "")).andExpect(status().isOk()));
            transaction.setRollbackOnly();
        });

        mvc.perform(bearer(get(PROFILE), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.avatarUrl").value(PUBLIC_BASE + path));
        verify(storage, never()).delete(id);
    }

    private String upload(String token, UUID id) throws Exception {
        String path = "/media/shadowtools/2026-12/" + id;
        when(storage.uploadMulti(anyString(), anyString(), any(byte[].class)))
                .thenReturn(Map.of("sm", path + "?size=sm", "md", path + "?size=md", "o", path));
        MockMultipartFile image = new MockMultipartFile(
                "file", "a.png", "image/png", HexFormat.of().parseHex("89504e470d0a1a0a"));
        mvc.perform(bearer(multipart(FILES + "/upload/multi").file(image), token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.urls.o").value(path));
        return path;
    }

    private ResultActions profile(String token, Map<String, String> fields) throws Exception {
        return mvc.perform(bearer(put(PROFILE), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(fields)));
    }
}
