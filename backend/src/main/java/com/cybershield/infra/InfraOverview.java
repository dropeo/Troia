package com.cybershield.infra;

import com.cybershield.integration.IntegrationStatus;

import java.time.Instant;
import java.util.List;

/**
 * @param agents real machines reporting through the C# agent; always real data, shown apart from the Zabbix/lab hosts
 */
public record InfraOverview(String source, IntegrationStatus status, String message, Instant checkedAt,
                            List<HostMetrics> hosts, List<Problem> problems, List<AgentHost> agents) {

    /** A host reported by the agent. stale = no report for more than STALE_MIN minutes (agent stopped or machine off). */
    public record AgentHost(HostMetrics metrics, Double uptimeHours, Instant lastSeen, boolean stale) { }

    static InfraOverview of(String source, IntegrationStatus status, String message, List<HostMetrics> hosts, List<Problem> problems) {
        return new InfraOverview(source, status, message, Instant.now(), hosts, problems, List.of());
    }

    InfraOverview withAgents(List<AgentHost> agents, List<Problem> agentProblems) {
        var all = new java.util.ArrayList<>(agentProblems);
        all.addAll(problems);
        return new InfraOverview(source, status, message, checkedAt, hosts, all, agents);
    }
}
