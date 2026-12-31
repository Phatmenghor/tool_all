package com.shadowtools.free.features.media.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.media.component.ImageNormalizer;
import com.shadowtools.free.features.media.component.ResourceStorageClient;
import com.shadowtools.free.features.media.mapper.FileMapper;
import com.shadowtools.free.features.media.models.Upload;
import com.shadowtools.free.features.media.repository.UploadRepository;
import com.shadowtools.free.features.media.service.impl.FileServiceImpl;
import com.shadowtools.free.features.sandbox.component.SandboxGate;
import com.shadowtools.free.features.sandbox.repository.ResourceRepository;
import com.shadowtools.free.shared.constant.LimitConstants;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockMultipartFile;

class FileServiceImplTest {

    private final UploadRepository uploads = mock(UploadRepository.class);
    private final ResourceRepository sandbox = mock(ResourceRepository.class);
    private final SandboxGate gate = mock(SandboxGate.class);
    private final ImageNormalizer normalizer = mock(ImageNormalizer.class);
    private final ResourceStorageClient storage = mock(ResourceStorageClient.class);
    private final FileMapper mapper = mock(FileMapper.class);
    private final FileServiceImpl service = new FileServiceImpl(uploads, sandbox, gate, normalizer, storage, mapper);
    private final HttpServletRequest request = new MockHttpServletRequest();
    private final MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", new byte[] {1});

    @Test
    void uploadStoresTheFileThenTheRow() {
        when(gate.open(request, false)).thenReturn(5L);
        when(normalizer.toPng(file)).thenReturn(new byte[100]);
        when(sandbox.next(5L)).thenReturn(77L);
        when(storage.upload(any(), any())).thenReturn("media/77.png");

        service.upload(request, file);

        verify(storage).upload(any(), eq("77.png"));
        verify(uploads).saveAndFlush(any(Upload.class));
    }

    @Test
    void uploadOverTheStorageLimitIsRefusedBeforeAnythingIsStored() {
        when(gate.open(request, false)).thenReturn(5L);
        when(normalizer.toPng(file)).thenReturn(new byte[100]);
        when(uploads.totalBytes(5L)).thenReturn(LimitConstants.MAX_STORAGE_BYTES);

        assertThat(assertThrows(ApiException.class, () -> service.upload(request, file)).getStatus()).isEqualTo(429);
        verify(storage, never()).upload(any(), any());
    }

    @Test
    void aFailedRowRemovesTheStoredFile() {
        when(gate.open(request, false)).thenReturn(5L);
        when(normalizer.toPng(file)).thenReturn(new byte[100]);
        when(storage.upload(any(), any())).thenReturn("media/1.png");
        when(uploads.saveAndFlush(any())).thenThrow(new IllegalStateException("db down"));

        assertThrows(IllegalStateException.class, () -> service.upload(request, file));

        verify(storage).deleteQuietly("media/1.png");
    }

    @Test
    void uploadMultipleNeedsOneToTenFiles() {
        when(gate.open(request, false)).thenReturn(5L);

        assertThat(assertThrows(ApiException.class, () -> service.uploadMultiple(request, new MockMultipartFile[0])).getMessage()).isEqualTo("FILE_COUNT");
        assertThat(assertThrows(ApiException.class, () -> service.uploadMultiple(request, new MockMultipartFile[11])).getStatus()).isEqualTo(400);
    }

    @Test
    void anUnknownFileIsNotFound() {
        when(gate.open(request, false)).thenReturn(5L);
        when(uploads.findByBoxIdAndId(5L, 9L)).thenReturn(Optional.empty());

        assertThat(assertThrows(ApiException.class, () -> service.get(request, 9)).getStatus()).isEqualTo(404);
        assertThat(assertThrows(ApiException.class, () -> service.delete(request, 9)).getStatus()).isEqualTo(404);
    }

    @Test
    void deleteRemovesTheRowAndTheStoredFile() {
        Upload upload = new Upload();
        upload.setMediaUrl("media/9.png");
        when(gate.open(request, false)).thenReturn(5L);
        when(uploads.findByBoxIdAndId(5L, 9L)).thenReturn(Optional.of(upload));

        service.delete(request, 9);

        verify(uploads).deleteFile(5L, 9L);
        verify(storage).delete("media/9.png");
    }
}
