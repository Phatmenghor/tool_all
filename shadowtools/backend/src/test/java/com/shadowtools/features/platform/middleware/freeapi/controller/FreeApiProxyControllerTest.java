package com.shadowtools.features.platform.middleware.freeapi.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.platform.middleware.freeapi.component.FreeApiProxy;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;

class FreeApiProxyControllerTest {
    private final FreeApiProxy proxy = mock(FreeApiProxy.class);
    private final FreeApiProxyController controller = new FreeApiProxyController(proxy);

    @Test
    void rejectsDeclaredOversizedBodyWithoutReadingIt() throws Exception {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getContentLengthLong()).thenReturn(64L * 1024 + 1);

        assertTooLarge(request);
        verify(request, never()).getInputStream();
    }

    @Test
    void limitsBodyWithoutContentLength() {
        MockHttpServletRequest request =
                new MockHttpServletRequest("POST", "/api/v1/api-keys") {
                    @Override
                    public long getContentLengthLong() {
                        return -1;
                    }
                };
        request.setContent(new byte[64 * 1024 + 1]);

        assertTooLarge(request);
    }

    private void assertTooLarge(HttpServletRequest request) {
        assertThatThrownBy(() -> controller.forward(request))
                .isInstanceOfSatisfying(
                        BusinessException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));
        verifyNoInteractions(proxy);
    }
}
