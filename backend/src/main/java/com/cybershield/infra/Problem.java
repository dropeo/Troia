package com.cybershield.infra;

import java.time.Instant;

/** An active monitoring problem (Zabbix trigger in PROBLEM state). severity: INFO, WARNING, AVERAGE, HIGH, DISASTER. */
public record Problem(String host, String severity, String name, Instant since) { }
