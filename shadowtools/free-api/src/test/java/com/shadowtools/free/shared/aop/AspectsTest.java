package com.shadowtools.free.shared.aop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.Signature;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.ResponseEntity;

class AspectsTest {

    private ProceedingJoinPoint call() throws Throwable {
        ProceedingJoinPoint pjp = mock(ProceedingJoinPoint.class);
        Signature signature = mock(Signature.class);
        when(signature.getDeclaringType()).thenReturn(String.class);
        when(signature.getName()).thenReturn("length");
        when(pjp.getSignature()).thenReturn(signature);

        return pjp;
    }

    @SuppressWarnings("unchecked")
    private ObjectProvider<MeterRegistry> providerOf(MeterRegistry registry) {
        ObjectProvider<MeterRegistry> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(registry);

        return provider;
    }

    @Test
    void performanceAspectReturnsTheResultAndRecordsATimer() throws Throwable {
        SimpleMeterRegistry meters = new SimpleMeterRegistry();
        ProceedingJoinPoint pjp = call();
        when(pjp.proceed()).thenReturn("result");

        Object result = new ServicePerformanceAspect(providerOf(meters)).measure(pjp);

        assertThat(result).isEqualTo("result");
        assertThat(meters.find("free.service.time").tag("class", "String").timer().count()).isEqualTo(1);
    }

    @Test
    void performanceAspectStillWorksWithoutAMeterRegistry() throws Throwable {
        ProceedingJoinPoint pjp = call();
        when(pjp.proceed()).thenReturn(42);

        assertThat(new ServicePerformanceAspect(providerOf(null)).measure(pjp)).isEqualTo(42);
    }

    @Test
    void performanceAspectRethrowsFailuresAndStillTimesThem() throws Throwable {
        SimpleMeterRegistry meters = new SimpleMeterRegistry();
        ProceedingJoinPoint pjp = call();
        when(pjp.proceed()).thenThrow(new IllegalStateException("boom"));

        assertThatThrownBy(() -> new ServicePerformanceAspect(providerOf(meters)).measure(pjp)).isInstanceOf(IllegalStateException.class);
        assertThat(meters.find("free.service.time").timer().count()).isEqualTo(1);
    }

    @Test
    void httpLoggingAspectNeverReadsArguments() throws Throwable {
        ProceedingJoinPoint pjp = mock(ProceedingJoinPoint.class);
        when(pjp.proceed()).thenReturn(ResponseEntity.ok("fine"));

        Object result = new HttpLoggingAspect().logCall(pjp);

        assertThat(result).isInstanceOf(ResponseEntity.class);
        // Arguments are where API keys and passwords would be, so they are never read
        verify(pjp, never()).getArgs();
    }

    @Test
    void httpLoggingAspectRethrowsFailures() throws Throwable {
        ProceedingJoinPoint pjp = mock(ProceedingJoinPoint.class);
        when(pjp.proceed()).thenThrow(new IllegalStateException("boom"));

        assertThatThrownBy(() -> new HttpLoggingAspect().logCall(pjp)).isInstanceOf(IllegalStateException.class).hasMessage("boom");
    }
}
