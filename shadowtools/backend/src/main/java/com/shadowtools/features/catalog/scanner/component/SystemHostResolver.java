package com.shadowtools.features.catalog.scanner.component;

import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.UnknownHostException;

@Component
public class SystemHostResolver implements HostResolver {

    @Override
    public InetAddress[] resolve(String asciiHost) throws UnknownHostException {
        return InetAddress.getAllByName(asciiHost);
    }
}
