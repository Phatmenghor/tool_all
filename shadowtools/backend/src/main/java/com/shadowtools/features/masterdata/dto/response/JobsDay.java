package com.shadowtools.features.masterdata.dto.response;

import lombok.Value;

/** One day of jobs: completed (incl. expired results), failed, and still queued / running. */
@Value
public class JobsDay {

    String date;
    long completed;
    long failed;
    long other;
}
