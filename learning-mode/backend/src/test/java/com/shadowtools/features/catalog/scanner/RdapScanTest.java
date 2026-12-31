package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.exception.GlobalExceptionHandler;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient.Header;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient.HopResult;
import com.shadowtools.features.catalog.scanner.component.PinnedHttpClient.Timing;
import com.shadowtools.features.catalog.scanner.component.ScanLimiter;
import com.shadowtools.features.catalog.scanner.component.TargetGuard.ParsedUrl;
import com.shadowtools.features.catalog.scanner.controller.PublicRdapController;
import com.shadowtools.features.catalog.scanner.dto.request.RdapScanRequest;
import com.shadowtools.features.catalog.scanner.dto.response.RdapScanResponse;
import com.shadowtools.features.catalog.scanner.service.RdapScanService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.util.List;

/** RDAP lookup with a stubbed HTTP client: no network is used. */
class RdapScanTest {

    private static final String RDAP_JSON =
            """
            {"rdapConformance":["rdap_level_0"],"objectClassName":"domain","handle":"2336799_DOMAIN_COM-VRSN",
             "ldhName":"EXAMPLE.COM","status":["client delete prohibited","client transfer prohibited"],
             "events":[{"eventAction":"registration","eventDate":"1995-08-14T04:00:00Z"},
                       {"eventAction":"expiration","eventDate":"2026-08-13T04:00:00Z"},
                       {"eventAction":"last changed","eventDate":"2025-08-14T07:01:44Z"},
                       {"eventAction":"last update of RDAP database","eventDate":"2026-12-25T00:00:00Z"}],
             "nameservers":[{"ldhName":"A.IANA-SERVERS.NET"},{"ldhName":"B.IANA-SERVERS.NET"}],
             "secureDNS":{"delegationSigned":true},
             "entities":[
               {"objectClassName":"entity","roles":["registrar"],"publicIds":[{"type":"IANA Registrar ID","identifier":"376"}],
                "vcardArray":["vcard",[["version",{},"text","4.0"],["fn",{},"text","RESERVED-Internet Assigned Numbers Authority"],
                                      ["email",{},"text","registrar-secret@example.org"]]]},
               {"objectClassName":"entity","roles":["registrant"],
                "vcardArray":["vcard",[["fn",{},"text","Jane Private Person"],["email",{},"text","jane.private@example.net"],
                                      ["tel",{},"text","+1-555-0100-secret"],["adr",{},"text",["","","1 Secret Street","","","",""]]]]},
               {"objectClassName":"entity","roles":["technical"],"vcardArray":["vcard",[["fn",{},"text","Tech Person"]]]}
             ]}
            """;

    private ScannerRig rig;
    private PinnedHttpClient client;
    private RdapScanService service;

    @BeforeEach
    void setUp() {
        rig = new ScannerRig();
        rig.resolver.on("rdap.org", "93.184.216.34");
        rig.resolver.on("rdap.verisign.com", "93.184.216.35");
        rig.resolver.on("internal.registry.example", "10.0.0.5");
        client = mock(PinnedHttpClient.class);
        service = new RdapScanService(rig.guard, client, rig.executor, rig.metrics, rig.props);
    }

    private static HopResult result(int status, String body, Header... headers) {
        byte[] bytes = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
        return new HopResult(status, "x", List.of(headers), "93.184.216.34", "TLSv1.3", bytes.length, bytes.length,
                false, bytes, new Timing(0, 0, 0, 0, 0), null);
    }

    private void stub(HopResult... answers) {
        var stubbing = when(client.fetch(any(), any(), any(), eq("GET"), any(), anyBoolean(), anyInt()));
        for (HopResult a : answers) stubbing = stubbing.thenReturn(a);
    }

    private RdapScanResponse scan(String domain) {
        RdapScanRequest r = new RdapScanRequest();
        r.setDomain(domain);
        return service.scan(r);
    }

    @Test
    void trimsTheAnswerToPublicRegistrationFacts() throws Exception {
        stub(result(200, RDAP_JSON));
        RdapScanResponse r = scan("Example.COM.");
        assertThat(r.outcome()).isEqualTo("OK");
        assertThat(r.domain()).isEqualTo("example.com");
        assertThat(r.status()).isEqualTo("REGISTERED");
        assertThat(r.registrar()).isEqualTo("RESERVED-Internet Assigned Numbers Authority");
        assertThat(r.statuses()).containsExactly("client delete prohibited", "client transfer prohibited");
        assertThat(r.created()).isEqualTo("1995-08-14T04:00:00Z");
        assertThat(r.updated()).isEqualTo("2025-08-14T07:01:44Z");
        assertThat(r.expires()).isEqualTo("2026-08-13T04:00:00Z");
        assertThat(r.nameServers()).containsExactly("a.iana-servers.net", "b.iana-servers.net");
        assertThat(r.dnssec()).isTrue();
        assertThat(r.note()).isNull();
        assertThat(r.source()).isEqualTo("rdap.org");

        String json = new ObjectMapper().writeValueAsString(r);
        for (String secret : new String[] {"Jane", "jane.private", "+1-555", "Secret Street", "registrar-secret", "Tech Person",
                "vcard", "registrant", "handle", "2336799"}) {
            assertThat(json).as(secret).doesNotContain(secret);
        }
        ArgumentCaptor<ParsedUrl> url = ArgumentCaptor.forClass(ParsedUrl.class);
        verify(client).fetch(any(), url.capture(), any(), eq("GET"), any(), anyBoolean(), anyInt());
        assertThat(url.getValue().toUrl()).isEqualTo("https://rdap.org/domain/example.com");
    }

    @Test
    void missingOptionalFieldsAreNullNotErrors() {
        stub(result(200, "{\"ldhName\":\"a.example\"}"));
        RdapScanResponse r = scan("a.example");
        assertThat(r.outcome()).isEqualTo("OK");
        assertThat(r.registrar()).isNull();
        assertThat(r.dnssec()).isNull();
        assertThat(r.statuses()).isEmpty();
        assertThat(r.nameServers()).isEmpty();
        assertThat(r.created()).isNull();
    }

    @Test
    void notFoundIsReportedAsLikelyUnregisteredNotAGuarantee() {
        stub(result(404, "{\"errorCode\":404}"));
        RdapScanResponse r = scan("surely-unregistered-xyz.com");
        assertThat(r.outcome()).isEqualTo("NOT_FOUND");
        assertThat(r.status()).isEqualTo("NOT_FOUND");
        assertThat(r.note()).contains("likely unregistered").contains("not a guarantee");
        assertThat(r.registrar()).isNull();
    }

    @Test
    void idnIsConvertedToAsciiBeforeTheRequest() {
        stub(result(404, null));
        RdapScanResponse r = scan("bücher.de");
        assertThat(r.domain()).isEqualTo("xn--bcher-kva.de");
        assertThat(r.unicodeName()).isEqualTo("bücher.de");
        ArgumentCaptor<ParsedUrl> url = ArgumentCaptor.forClass(ParsedUrl.class);
        verify(client).fetch(any(), url.capture(), any(), eq("GET"), any(), anyBoolean(), anyInt());
        assertThat(url.getValue().toUrl()).isEqualTo("https://rdap.org/domain/xn--bcher-kva.de");
    }

    @Test
    void followsTheRegistryRedirectToAPublicHost() {
        stub(result(302, null, new Header("Location", "https://rdap.verisign.com/com/v1/domain/example.com")),
                result(200, RDAP_JSON));
        RdapScanResponse r = scan("example.com");
        assertThat(r.outcome()).isEqualTo("OK");
        assertThat(r.redirects()).isEqualTo(1);
        ArgumentCaptor<ParsedUrl> url = ArgumentCaptor.forClass(ParsedUrl.class);
        verify(client, times(2)).fetch(any(), url.capture(), any(), eq("GET"), any(), anyBoolean(), anyInt());
        assertThat(url.getAllValues().get(1).toUrl()).isEqualTo("https://rdap.verisign.com/com/v1/domain/example.com");
    }

    @Test
    void neverFollowsARedirectToABlockedOrInsecureTarget() {
        String[] locations = {
            "https://127.0.0.1/domain/x", "https://10.0.0.1/", "https://[::1]/", "https://169.254.169.254/latest/meta-data/",
            "https://localhost/", "https://internal.registry.example/domain/x", // name resolves to 10.0.0.5
            "http://rdap.verisign.com/insecure", "https://rdap.verisign.com:8443/other-port", "ftp://rdap.verisign.com/",
            "https://user:pw@rdap.verisign.com/", "https://2130706433/"
        };
        for (String location : locations) {
            org.mockito.Mockito.reset(client);
            stub(result(302, null, new Header("Location", location)), result(200, RDAP_JSON));
            RdapScanResponse r = scan("example.com");
            assertThat(r.outcome()).as(location).isEqualTo("REDIRECT_BLOCKED");
            verify(client, times(1)).fetch(any(), any(), any(), eq("GET"), any(), anyBoolean(), anyInt());
        }
    }

    @Test
    void redirectLoopsAndMissingLocationsStop() {
        stub(result(302, null, new Header("Location", "https://rdap.verisign.com/a")));
        assertThat(scan("example.com").outcome()).isEqualTo("INVALID_RESPONSE");
        org.mockito.Mockito.reset(client);
        stub(result(301, null));
        assertThat(scan("example.com").outcome()).isEqualTo("INVALID_RESPONSE");
    }

    @Test
    void upstreamProblemsHaveFixedOutcomes() {
        stub(result(429, null));
        assertThat(scan("example.com").outcome()).isEqualTo("RATE_LIMITED");
        org.mockito.Mockito.reset(client);
        stub(result(503, "down"));
        assertThat(scan("example.com").outcome()).isEqualTo("UPSTREAM_ERROR");
        org.mockito.Mockito.reset(client);
        stub(result(200, "<html>not json</html>"));
        assertThat(scan("example.com").outcome()).isEqualTo("INVALID_RESPONSE");
        org.mockito.Mockito.reset(client);
        stub(result(200, "[1,2,3]"));
        assertThat(scan("example.com").outcome()).isEqualTo("INVALID_RESPONSE");
        org.mockito.Mockito.reset(client);
        stub(new HopResult(200, "OK", List.of(), "93.184.216.34", null, 5_000_000, 1_048_576, true,
                new byte[10], new Timing(0, 0, 0, 0, 0), null));
        assertThat(scan("example.com").outcome()).isEqualTo("TOO_LARGE");
        org.mockito.Mockito.reset(client);
        stub(new HopResult(null, null, List.of(), null, null, -1, 0, false, null, new Timing(0, 0, 0, 0, 0), "TIMEOUT"));
        assertThat(scan("example.com").outcome()).isEqualTo("TIMEOUT");
        org.mockito.Mockito.reset(client);
        stub(new HopResult(null, null, List.of(), null, null, -1, 0, false, null, new Timing(0, 0, 0, 0, 0), "CONNECT_FAILED"));
        assertThat(scan("example.com").outcome()).isEqualTo("CONNECT_FAILED");
    }

    @Test
    void rejectsAnythingThatIsNotAPlainHostname() {
        String[] bad = {"", "   ", "example", "127.0.0.1", "10.0.0.1", "1.2.3.4", "0x7f.1", "2130706433", "[::1]", "::1",
                "https://example.com", "example.com/path", "example.com?x=1", "example.com#f", "example.com:8080",
                "user@example.com", "exa mple.com", "exa\nmple.com", "-bad.com", "bad-.com", "a..com", "*.example.com",
                "under_score.com", "a".repeat(64) + ".com", "x".repeat(300), "exam%70le.com", "\\\\evil.com"};
        for (String domain : bad) {
            assertThatThrownBy(() -> scan(domain)).as(domain).isInstanceOfSatisfying(BusinessException.class, e -> {
                assertThat(e.getStatus().value()).isEqualTo(400);
                assertThat(e.getErrorCode()).isEqualTo("INVALID_TARGET");
            });
        }
        verify(client, times(0)).fetch(any(), any(), any(), any(), any(), anyBoolean(), anyInt());
    }

    @Test
    void controllerUsesTheEnvelopeValidatesAndLimits() throws Exception {
        stub(result(200, RDAP_JSON));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new PublicRdapController(service, new ScanLimiter(2, 100, System::currentTimeMillis)))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        mvc.perform(post("/api/v1/public/scan/rdap").contentType(MediaType.APPLICATION_JSON).content("{\"domain\":\"example.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.outcome").value("OK"))
                .andExpect(jsonPath("$.data.registrar").value("RESERVED-Internet Assigned Numbers Authority"))
                .andExpect(jsonPath("$.data.nameServers.length()").value(2))
                .andExpect(jsonPath("$.data.entities").doesNotExist());
        mvc.perform(post("/api/v1/public/scan/rdap").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("VALIDATION_ERROR"));
        mvc.perform(post("/api/v1/public/scan/rdap").contentType(MediaType.APPLICATION_JSON).content("{\"domain\":\"http://127.0.0.1/\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("INVALID_TARGET"));
        mvc.perform(post("/api/v1/public/scan/rdap").contentType(MediaType.APPLICATION_JSON).content("{\"domain\":\"example.com\"}"))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.data.errorCode").value("RATE_LIMITED"));
    }
}
