package com.shadowtools.shared.aop;

import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.annotation.AfterReturning;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.stereotype.Component;

/** Global AOP aspect that records audit entries for methods annotated with {@link Audited}. */
@Aspect
@Component
@RequiredArgsConstructor
@Slf4j
public class AuditAspect {

    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;

    /** Records the action and target declared by the audited method. */
    @AfterReturning(pointcut = "@annotation(audited)")
    public void recordAudit(JoinPoint jp, Audited audited) {
        try {
            String actor = securityUtils.currentEmail();
            String entityId =
                    jp.getArgs().length > 0 && jp.getArgs()[0] != null
                            ? jp.getArgs()[0].toString()
                            : null;
            String details =
                    audited.details().isBlank() ? jp.getSignature().getName() : audited.details();
            auditLogService.record(
                    actor, audited.action(), audited.entityType(), entityId, details);
        } catch (Exception ex) {
            log.warn(
                    "AuditAspect failed for {}.{}: {}",
                    jp.getSignature().getDeclaringTypeName(),
                    jp.getSignature().getName(),
                    ex.getMessage());
        }
    }
}
