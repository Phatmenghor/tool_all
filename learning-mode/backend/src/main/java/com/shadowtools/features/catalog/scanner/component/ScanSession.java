package com.shadowtools.features.catalog.scanner.component;

import java.io.Closeable;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** One scan's total deadline plus every socket it opened, so a deadline can really cut it off. */
public final class ScanSession {

    /** Thrown when the total deadline has passed. */
    public static final class DeadlineExceeded extends RuntimeException {
        private static final long serialVersionUID = 1L;

        public DeadlineExceeded() {
            super("deadline", null, false, false);
        }
    }

    private final long deadlineNanos;
    private final List<Closeable> open = new ArrayList<>();
    private boolean aborted;

    public ScanSession(long deadlineMillis) {
        this.deadlineNanos = System.nanoTime() + deadlineMillis * 1_000_000L;
    }

    public long remainingMillis() {
        return Math.max(0, (deadlineNanos - System.nanoTime()) / 1_000_000L);
    }

    public boolean expired() {
        return remainingMillis() <= 0;
    }

    public void check() {
        if (expired() || isAborted()) throw new DeadlineExceeded();
    }

    /** Smaller of a per-phase timeout and what is left of the total deadline (at least 1 ms). */
    public int timeout(int phaseMillis) {
        check();
        return (int) Math.max(1, Math.min(phaseMillis, remainingMillis()));
    }

    public synchronized <T extends Closeable> T track(T resource) throws IOException {
        if (aborted) {
            resource.close();
            throw new DeadlineExceeded();
        }
        open.add(resource);
        return resource;
    }

    public synchronized void untrack(Closeable resource) {
        open.remove(resource);
    }

    private synchronized boolean isAborted() {
        return aborted;
    }

    /** Closes everything still open; blocked reads fail immediately. */
    public synchronized void abort() {
        aborted = true;
        for (Closeable c : open) {
            try {
                c.close();
            } catch (IOException ignored) {
                // closing is best effort
            }
        }
        open.clear();
    }
}
