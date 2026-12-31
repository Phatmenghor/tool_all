package com.shadowtools.features.platform.middleware.freeapi.component;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.io.IOException;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.concurrent.CompletionException;
import java.util.concurrent.Flow;
import org.junit.jupiter.api.Test;

class FreeApiProxyTest {
    @Test
    void cancelsOversizedUpstreamBodyWhileReceivingChunks() {
        HttpResponse.BodySubscriber<byte[]> subscriber =
                FreeApiProxy.RESPONSE_BODY_HANDLER.apply(mock(HttpResponse.ResponseInfo.class));
        Flow.Subscription subscription = mock(Flow.Subscription.class);
        subscriber.onSubscribe(subscription);
        subscriber.onNext(List.of(ByteBuffer.allocate(2 * 1024 * 1024)));
        subscriber.onNext(List.of(ByteBuffer.wrap(new byte[] {1})));

        verify(subscription).cancel();
        assertThatThrownBy(() -> subscriber.getBody().toCompletableFuture().join())
                .isInstanceOf(CompletionException.class)
                .hasCauseInstanceOf(IOException.class);
    }
}
