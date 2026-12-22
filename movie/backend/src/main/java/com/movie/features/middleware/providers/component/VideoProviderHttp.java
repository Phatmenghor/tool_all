package com.movie.features.middleware.providers.component;

import static com.movie.shared.constant.VideoConstants.VIDEO_EXTENSIONS;

import static java.nio.charset.StandardCharsets.UTF_8;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;

import lombok.Value;
import lombok.extern.slf4j.Slf4j;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublisher;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Component
public class VideoProviderHttp {
    private static final String USER_AGENT_HEADER = "User-Agent";
    private static final String SCHEME_HTTPS = "https";
    private static final int HTTPS_PORT = 443;

    private final ObjectMapper json;
    private final VideoIntegrationProperties.Http settings;
    private final HttpClient healthClient;
    private final HttpClient uploadClient;
    private final HttpClient proxyHealthClient;
    private final HttpClient proxyUploadClient;

    /** Builds the two clients (probe and upload) from the configured timeouts. */
    public VideoProviderHttp(ObjectMapper json, VideoIntegrationProperties properties) {
        this.json = json;
        this.settings = properties.getHttp();
        this.healthClient = client(Duration.ofMillis(settings.getHealthConnectTimeoutMs()));
        this.uploadClient = client(Duration.ofMillis(settings.getUploadConnectTimeoutMs()));
        String proxyHost = settings.getEgressProxyHost();
        if (proxyHost == null || proxyHost.isBlank()) {
            proxyHealthClient = null;
            proxyUploadClient = null;
        } else {
            var proxy =
                    ProxySelector.of(
                            InetSocketAddress.createUnresolved(
                                    proxyHost, settings.getEgressProxyPort()));
            proxyHealthClient =
                    clientBuilder(Duration.ofMillis(settings.getHealthConnectTimeoutMs()))
                            .proxy(proxy)
                            .build();
            proxyUploadClient =
                    clientBuilder(Duration.ofMillis(settings.getUploadConnectTimeoutMs()))
                            .proxy(proxy)
                            .build();
        }
    }

    private static HttpClient client(Duration connectTimeout) {
        return clientBuilder(connectTimeout).build();
    }

    private static HttpClient.Builder clientBuilder(Duration connectTimeout) {
        return HttpClient.newBuilder()
                .connectTimeout(connectTimeout)
                .followRedirects(HttpClient.Redirect.NEVER);
    }

    /** Status code and the (size-limited) text body of a probe response. */
    @Value
    public static class Response {
        int statusCode;
        String body;
    }

    /**
     * All outbound requests go to fixed provider hosts or to admin-approved PeerTube origins;
     * redirects are never followed.
     */
    public Response get(URI uri, boolean checkAddress) throws IOException, InterruptedException {
        var request = probeRequest(uri, checkAddress);
        var client = resolveClient(uri, checkAddress, proxyHealthClient, healthClient);
        var response =
                exchange(
                        client,
                        request,
                        info ->
                                info.statusCode() == 200
                                        ? limitedBody().apply(info)
                                        : HttpResponse.BodySubscribers.replacing(new byte[0]));
        return new Response(response.statusCode(), new String(response.body(), UTF_8));
    }

    /** Health checks use only the headers and immediately close the response stream. */
    public int status(URI uri, boolean checkAddress) throws IOException, InterruptedException {
        var request = probeRequest(uri, checkAddress);
        var client = resolveClient(uri, checkAddress, proxyHealthClient, healthClient);
        var response = exchange(client, request, HttpResponse.BodyHandlers.ofInputStream());
        try (var ignored = response.body()) {
            return response.statusCode();
        }
    }

    private HttpRequest probeRequest(URI uri, boolean checkAddress) {
        if (checkAddress) validatePublicHost(uri);
        return request(uri)
                .timeout(Duration.ofMillis(settings.getProbeTimeoutMs()))
                .header(USER_AGENT_HEADER, settings.getUserAgent())
                .GET()
                .build();
    }

    private HttpClient resolveClient(
            URI uri, boolean checkAddress, HttpClient proxyClient, HttpClient directClient)
            throws IOException {
        if (!checkAddress) return directClient;
        if (proxyClient != null) return proxyClient;
        verifyResolvedAddresses(uri);
        return directClient;
    }

    private void verifyResolvedAddresses(URI uri) throws IOException {
        InetAddress[] addresses;
        try {
            addresses = resolveHost(uri.getHost());
        } catch (UnknownHostException unresolved) {
            throw new IOException("Provider host could not be resolved", unresolved);
        }
        if (addresses == null || addresses.length == 0) {
            throw new IOException("Provider host returned no addresses");
        }
        for (InetAddress address : addresses) {
            if (VideoUrls.privateAddress(address)) {
                throw ApiException.badRequest("Blocked address");
            }
        }
    }

    protected InetAddress[] resolveHost(String host) throws UnknownHostException {
        return InetAddress.getAllByName(host);
    }

    private HttpResponse.BodyHandler<byte[]> limitedBody() {
        return HttpResponse.BodyHandlers.limiting(
                HttpResponse.BodyHandlers.ofByteArray(), settings.getResponseLimitBytes());
    }

    private static <T> HttpResponse<T> exchange(
            HttpClient client, HttpRequest request, HttpResponse.BodyHandler<T> body)
            throws IOException, InterruptedException {
        // The asynchronous exchange remains pending until the body subscriber completes.
        var pending = client.sendAsync(request, body);
        try {
            long timeout = request.timeout().orElseThrow().toMillis();
            return pending.get(timeout, TimeUnit.MILLISECONDS);
        } catch (TimeoutException timeout) {
            pending.cancel(true);
            throw new HttpTimeoutException("Provider response timed out");
        } catch (InterruptedException interrupted) {
            pending.cancel(true);
            throw interrupted;
        } catch (ExecutionException failed) {
            throw new IOException("Provider exchange failed", failed.getCause());
        }
    }

    public HttpRequest multipart(
            URI uri, Map<String, String> fields, String part, MultipartFile file, String token) {
        String boundary = "ShadowMovies-" + UUID.randomUUID();
        var body = new ArrayList<BodyPublisher>();
        fields.forEach(
                (name, value) ->
                        body.add(
                                BodyPublishers.ofString(
                                        "--"
                                                + boundary
                                                + "\r\nContent-Disposition: form-data; name=\""
                                                + name
                                                + "\"\r\n\r\n"
                                                + value
                                                + "\r\n")));
        String extension = VIDEO_EXTENSIONS.get(file.getContentType());
        body.add(
                BodyPublishers.ofString(
                        "--"
                                + boundary
                                + "\r\nContent-Disposition: form-data; name=\""
                                + part
                                + "\"; filename=\"video."
                                + extension
                                + "\"\r\nContent-Type: "
                                + file.getContentType()
                                + "\r\n\r\n"));
        var stream =
                BodyPublishers.ofInputStream(
                        () -> {
                            try {
                                return file.getInputStream();
                            } catch (IOException exception) {
                                throw new UncheckedIOException(exception);
                            }
                        });
        body.add(BodyPublishers.fromPublisher(stream, file.getSize()));
        body.add(BodyPublishers.ofString("\r\n--" + boundary + "--\r\n"));
        var request =
                request(uri)
                        .timeout(Duration.ofMinutes(settings.getMultipartTimeoutMinutes()))
                        .header(
                                "Content-Type",
                                MediaType.MULTIPART_FORM_DATA_VALUE + "; boundary=" + boundary);
        authorize(request, token);
        return request.POST(BodyPublishers.concat(body.toArray(BodyPublisher[]::new))).build();
    }

    public JsonNode sendUpload(HttpRequest request) throws IOException, InterruptedException {
        return sendUpload(request, uploadClient);
    }

    /**
     * Sends an upload to a runtime-supplied public HTTPS host, using the CONNECT proxy when
     * configured or enforcing public DNS resolution directly otherwise.
     */
    public JsonNode sendExternalUpload(HttpRequest request)
            throws IOException, InterruptedException {
        validatePublicHost(request.uri());
        return sendUpload(
                request, resolveClient(request.uri(), true, proxyUploadClient, uploadClient));
    }

    private JsonNode sendUpload(HttpRequest request, HttpClient client)
            throws InterruptedException {
        try {
            var result =
                    exchange(
                            client,
                            request,
                            info ->
                                    info.statusCode() >= 200 && info.statusCode() < 300
                                            ? limitedBody().apply(info)
                                            : HttpResponse.BodySubscribers.replacing(new byte[0]));
            if (result.statusCode() < 200 || result.statusCode() >= 300) {
                log.warn("Provider returned HTTP {}", result.statusCode());
                throw remoteFailure();
            }
            JsonNode body = json.readTree(result.body());
            if (body == null || !body.isObject()) throw remoteFailure();
            return body;
        } catch (IOException failure) {
            throw remoteFailure();
        }
    }

    public JsonNode post(URI uri, String token) throws IOException, InterruptedException {
        return sendUpload(authorize(request(uri), token).POST(BodyPublishers.noBody()).build());
    }

    public JsonNode postForm(URI uri, String body) throws IOException, InterruptedException {
        return sendUpload(
                request(uri)
                        .header("Content-Type", MediaType.APPLICATION_FORM_URLENCODED_VALUE)
                        .POST(BodyPublishers.ofString(body))
                        .build());
    }

    public JsonNode postJson(URI uri, String token, Map<String, ?> body)
            throws IOException, InterruptedException {
        return sendUpload(
                authorize(request(uri), token)
                        .header("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                        .POST(BodyPublishers.ofByteArray(json.writeValueAsBytes(body)))
                        .build());
    }

    private static HttpRequest.Builder authorize(HttpRequest.Builder request, String token) {
        if (token != null) request.header("Authorization", "Bearer " + token);
        return request;
    }

    private HttpRequest.Builder request(URI uri) {
        return HttpRequest.newBuilder(uri)
                .timeout(Duration.ofMillis(settings.getRequestTimeoutMs()))
                .header("Accept", MediaType.APPLICATION_JSON_VALUE);
    }

    /**
     * Accepts only an official Dailymotion HTTPS upload address; anything else is a bad gateway.
     */
    public URI dailymotionUploadUri(String value) throws IOException {
        URI uri;
        try {
            uri = VideoUrls.https(value);
        } catch (ApiException invalid) {
            throw remoteFailure();
        }
        if (!uri.getHost().toLowerCase(Locale.ROOT).endsWith(".dailymotion.com")
                || uri.getPort() != -1 && uri.getPort() != HTTPS_PORT) {
            throw remoteFailure();
        }
        if (!VideoUrls.publicHostname(uri.getHost())) throw remoteFailure();
        return uri;
    }

    private static void validatePublicHost(URI uri) {
        if (!SCHEME_HTTPS.equals(uri.getScheme()) || !VideoUrls.publicHostname(uri.getHost())) {
            throw ApiException.badRequest("Blocked address");
        }
    }

    public String required(JsonNode data, String key) {
        String value = data == null ? "" : data.path(key).asText("");
        if (value.isBlank()) throw remoteFailure();
        return value;
    }

    public static ApiException remoteFailure() {
        return ApiException.badGateway("The provider did not accept the video", null);
    }
}
