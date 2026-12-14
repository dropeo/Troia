package com.cybershield.infra;

import com.cybershield.integration.IntegrationStatus;

import java.time.Instant;
import java.util.List;

public record InfraOverview(String source, IntegrationStatus status, String message, Instant checkedAt,
                            List<HostMetrics> hosts, List<Problem> problems) {
    static InfraOverview of(String source, IntegrationStatus status, String message, List<HostMetrics> hosts, List<Problem> problems) {
        return new InfraOverview(source, status, message, Instant.now(), hosts, problems);
    }
}
