package com.shadowtools.features.masterdata.dto.response;

import lombok.Value;

/** Job volume for one tool in the dashboard top-tools breakdown. */
@Value
public class TopToolUsage {

    String tool;
    long jobs;
}
