package com.shadowtools.shared.aop;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class HttpLoggingAspectMaskTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void masksSecretFieldsAtAnyDepthAndKeepsTheRest() throws Exception {
        JsonNode tree =
                mapper.readTree(
                        """
                        {"email":"a@b.c","password":"hunter2","accessToken":"a1","refreshToken":"r1",
                         "Authorization":"Bearer x","cookie":"sid=1","apiKey":"k","otp":"123456","code":"987",
                         "nested":{"secret":"s","list":[{"token":"t","name":"Ann"}]},
                         "downloadUrl":"https://h/f?token=abc&x=1","nothing":null}
                        """);
        HttpLoggingAspect.mask(tree);
        String out = tree.toString();
        for (String leaked : new String[] {"hunter2", "\"a1\"", "\"r1\"", "Bearer x", "sid=1", "\"k\"", "123456", "987", "\"s\"", "\"t\"", "token=abc"}) {
            assertThat(out).doesNotContain(leaked);
        }
        assertThat(tree.get("email").asText()).isEqualTo("a@b.c");
        assertThat(tree.get("nested").get("list").get(0).get("name").asText()).isEqualTo("Ann");
        assertThat(tree.get("downloadUrl").asText()).isEqualTo("https://h/f?token=***&x=1");
        assertThat(tree.get("nothing").isNull()).isTrue();
    }
}
