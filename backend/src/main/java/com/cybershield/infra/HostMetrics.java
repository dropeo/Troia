package com.cybershield.infra;

import java.util.List;

/**
 * Current state of one monitored server. Percentages are 0-100; null = metric not collected.
 * @param services service name -> running (lab data only for now; Zabbix needs per-service item keys)
 */
public record HostMetrics(String name, String os, String ip, boolean available,
                          Double cpuPct, Double memPct, Double diskPct, List<Service> services) {
    public record Service(String name, boolean running) { }
}
