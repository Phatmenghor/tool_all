package com.shadowtools.features.platform.middleware.files.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shadowtools.config.AppProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.security.SecurityUtils;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class MediaUrlsTest {
    private static final String ID = "0b0e5f0e-7d3f-4c61-9b52-5f1d4f0a9c11";
    private static final String PATH = "/media/shadowtools/2026-12/" + ID;
    private final MediaUrls urls = create();

    private static MediaUrls create() {
        AppProperties.Media media = new AppProperties.Media();
        AppProperties props = new AppProperties();
        props.setMedia(media);
        media.setPublicUrl("https://img.example.test/");
        media.setProject("shadowtools");
        SecurityUtils security = mock(SecurityUtils.class);
        when(security.currentUserId()).thenReturn(UUID.randomUUID());
        return new MediaUrls(props, mock(MediaOwnership.class), security);
    }

    @Test
    void toPublicPrefixesRelativePathsOnly() {
        assertThat(urls.toPublic(PATH)).isEqualTo("https://img.example.test" + PATH);
        assertThat(urls.toPublic("https://lh3.google.com/a.jpg"))
                .isEqualTo("https://lh3.google.com/a.jpg");
        assertThat(urls.toPublic(" ")).isNull();
        assertThat(urls.toPublic(null)).isNull();
    }

    @Test
    void toStoredAcceptsPublicUrlRelativePathAndExternalUrl() {
        assertThat(urls.toStored("https://img.example.test" + PATH + "?size=sm")).isEqualTo(PATH);
        assertThat(urls.toStored(PATH)).isEqualTo(PATH);
        assertThat(urls.toStored("https://lh3.google.com/a.jpg"))
                .isEqualTo("https://lh3.google.com/a.jpg");
        assertThat(urls.toStored("")).isNull();
    }

    @Test
    void toStoredRejectsForeignProjectsAndGarbage() {
        assertThatThrownBy(() -> urls.toStored("/media/other/2026-12/" + ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> urls.toStored("/api/v1/public/files/" + ID))
                .isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> urls.toStored("javascript:alert(1)"))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void imageIdOnlyForOwnPaths() {
        assertThat(urls.imageId(PATH)).contains(UUID.fromString(ID));
        assertThat(urls.imageId("https://x.test/a.png")).isEmpty();
        assertThat(urls.imageId(null)).isEmpty();
    }
}
