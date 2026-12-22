package com.movie.features.video;

import static org.junit.jupiter.api.Assertions.*;

import com.movie.features.middleware.providers.component.VideoUrls;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.net.InetAddress;
import java.util.List;
import java.util.Set;

class VideoUrlsTest {
    private static final Set<String> PEERTUBE = Set.of("https://peertube.example.org");

    @Test
    void dailymotionUrlsNormalizeToTrustedEmbeds() {
        for (String input :
                List.of(
                        "x8abcde",
                        "https://www.dailymotion.com/video/x8abcde",
                        "https://dailymotion.com/video/x8abcde_some-title_news",
                        "https://dai.ly/x8abcde",
                        "https://www.dailymotion.com/embed/video/x8abcde",
                        "https://geo.dailymotion.com/player.html?video=x8abcde",
                        "https://geo.dailymotion.com/player/x1234.html?video=x8abcde")) {
            var parsed = VideoUrls.parse("DAILYMOTION", input, PEERTUBE);
            assertEquals("x8abcde", parsed.getExternalId(), input);
            assertEquals("https://www.dailymotion.com/embed/video/x8abcde", parsed.getEmbedUrl());
        }
        for (String input :
                List.of(
                        "https://dailymotion.com.evil.example/video/x8abcde",
                        "http://www.dailymotion.com/video/x8abcde",
                        "https://www.dailymotion.com@evil.example/video/x8abcde",
                        "javascript:alert(1)",
                        "https://www.dailymotion.com/video/x8/../../a",
                        "<iframe src=\"https://www.dailymotion.com/embed/video/x8abcde\"></iframe>",
                        "https://127.0.0.1/video/x8abcde",
                        "")) {
            assertThrows(
                    ResponseStatusException.class,
                    () -> VideoUrls.parse("DAILYMOTION", input, PEERTUBE),
                    input);
        }
    }

    @Test
    void rumbleAcceptsEmbedUrlsAndRejectsPagesAndOtherHosts() {
        for (String input :
                List.of(
                        "v5abc12",
                        "https://rumble.com/embed/v5abc12/",
                        "https://rumble.com/embed/v5abc12",
                        "https://www.rumble.com/embed/v5abc12/")) {
            var parsed = VideoUrls.parse("RUMBLE", input, PEERTUBE);
            assertEquals("https://rumble.com/embed/v5abc12/", parsed.getEmbedUrl(), input);
        }
        var page =
                assertThrows(
                        ResponseStatusException.class,
                        () ->
                                VideoUrls.parse(
                                        "RUMBLE",
                                        "https://rumble.com/v5abc12-my-movie.html",
                                        PEERTUBE));
        assertTrue(page.getReason().contains("embed"));
        for (String input :
                List.of(
                        "https://rumble.com.evil.example/embed/v5abc12/",
                        "https://rumble.com/embed/../x/",
                        "https://evil.example/embed/v5abc12/")) {
            assertThrows(
                    ResponseStatusException.class,
                    () -> VideoUrls.parse("RUMBLE", input, PEERTUBE),
                    input);
        }
    }

    @Test
    void peertubeRequiresApprovedOriginAndBuildsEmbedFromTheOrigin() {
        String id = "52a10666-3a18-4e73-93da-e8d3c12c305a";
        for (String input :
                List.of(
                        "https://peertube.example.org/w/" + id,
                        "https://PeerTube.Example.org/videos/watch/" + id,
                        "https://peertube.example.org/videos/embed/" + id,
                        "https://peertube.example.org:443/w/" + id)) {
            var parsed = VideoUrls.parse("PEERTUBE", input, PEERTUBE);
            assertEquals(
                    "https://peertube.example.org/videos/embed/" + id, parsed.getEmbedUrl(), input);
        }
        for (String input :
                List.of(
                        "https://other.example.org/w/" + id,
                        "https://peertube.example.org.evil.example/w/" + id,
                        "https://peertube.example.org:8443/w/" + id,
                        "http://peertube.example.org/w/" + id,
                        "https://127.0.0.1/w/" + id,
                        "https://peertube.example.org/w/p/" + id,
                        id)) {
            assertThrows(
                    ResponseStatusException.class,
                    () -> VideoUrls.parse("PEERTUBE", input, PEERTUBE),
                    input);
        }
    }

    @Test
    void unsupportedProvidersAreRejected() {
        for (String provider : List.of("YOUTUBE", "LOCAL_STORAGE", "VIMEO", "", "dailymotion")) {
            assertThrows(
                    ResponseStatusException.class,
                    () ->
                            VideoUrls.parse(
                                    provider,
                                    "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
                                    PEERTUBE),
                    provider);
        }
        assertThrows(
                ResponseStatusException.class, () -> VideoUrls.parse(null, "x8abcde", PEERTUBE));
    }

    @Test
    void approvedOriginsMustBePublicHttpsOrigins() {
        assertEquals(
                "https://peertube.example.org",
                VideoUrls.normalizeOrigin("https://PeerTube.example.org/"));
        assertEquals(
                "https://p.example.org:8443",
                VideoUrls.normalizeOrigin("https://p.example.org:8443"));
        for (String input :
                List.of(
                        "http://peertube.example.org",
                        "https://localhost",
                        "https://127.0.0.1",
                        "https://[::1]",
                        "https://10.0.0.5",
                        "https://intranet.local",
                        "https://printer.internal",
                        "https://user:pw@peertube.example.org",
                        "https://peertube.example.org/path",
                        "https://peertube.example.org/?x=1",
                        "ftp://peertube.example.org",
                        "peertube.example.org",
                        "")) {
            assertThrows(
                    ResponseStatusException.class, () -> VideoUrls.normalizeOrigin(input), input);
        }
    }

    @Test
    void privateAddressesAreBlockedForOutboundRequests() throws Exception {
        for (String ip :
                List.of(
                        "127.0.0.1",
                        "10.1.2.3",
                        "172.16.0.1",
                        "192.168.1.1",
                        "169.254.169.254",
                        "100.64.0.1",
                        "0.0.0.0",
                        "::1",
                        "fc00::1",
                        "fe80::1",
                        "224.0.0.1",
                        "255.255.255.255")) {
            assertTrue(VideoUrls.privateAddress(InetAddress.getByName(ip)), ip);
        }
        for (String ip : List.of("8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111")) {
            assertFalse(VideoUrls.privateAddress(InetAddress.getByName(ip)), ip);
        }
    }
}
