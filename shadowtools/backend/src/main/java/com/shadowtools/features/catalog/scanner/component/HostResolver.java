package com.shadowtools.features.catalog.scanner.component;

import java.net.InetAddress;
import java.net.UnknownHostException;

/** Name resolution seam: production uses the system resolver, tests inject their own. */
public interface HostResolver {

    InetAddress[] resolve(String asciiHost) throws UnknownHostException;
}
