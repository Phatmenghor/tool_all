package com.shadowtools.features.catalog.masterdata.component;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Counts the category tree once after startup, so the first visitor does not wait for it. */
@Slf4j
@Component
@ConditionalOnProperty(
        name = "app.catalog.warm-category-counts",
        havingValue = "true",
        matchIfMissing = true)
public class CategoryCountWarmup {

    private final CategoryTree categoryTree;
    private final TransactionTemplate readOnly;

    public CategoryCountWarmup(CategoryTree categoryTree, PlatformTransactionManager transactions) {
        this.categoryTree = categoryTree;
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
    }

    /** Runs on its own thread; a failure only leaves the counting to the first request. */
    @EventListener(ApplicationReadyEvent.class)
    public void warm() {
        Thread.ofPlatform().name("category-count-warmup").daemon().start(this::count);
    }

    private void count() {
        try {
            readOnly.executeWithoutResult(status -> categoryTree.load());
        } catch (RuntimeException e) {
            log.warn("Could not warm the category counts", e);
        }
    }
}
