package com.cybershield.infra;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.*;

/**
 * Read-only client for the official Zabbix JSON-RPC API (Zabbix 7.x: POST /api_jsonrpc.php,
 * API token sent as "Authorization: Bearer"). Uses only host.get, item.get and trigger.get.
 * shortcut: item keys follow the stock "Linux by Zabbix agent" / "Windows by Zabbix agent" templates;
 * verify them on the first real connection.
 */
class ZabbixClient {

    private static final String[] SEVERITY = {"NOT_CLASSIFIED", "INFO", "WARNING", "AVERAGE", "HIGH", "DISASTER"};
    private final RestClient http;

    ZabbixClient(String baseUrl, String token) {
        this.http = RestClient.builder().baseUrl(baseUrl)
                .defaultHeader("Authorization", "Bearer " + token).build();
    }

    private JsonNode call(String method, Map<String, Object> params) {
        JsonNode res = http.post().uri("/api_jsonrpc.php").contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("jsonrpc", "2.0", "method", method, "params", params, "id", 1))
                .retrieve().body(JsonNode.class);
        if (res == null || res.has("error")) throw new IllegalStateException("Zabbix " + method + " failed");
        return res.get("result");
    }

    List<HostMetrics> hosts() {
        JsonNode hosts = call("host.get", Map.of("output", List.of("hostid", "name"), "monitored_hosts", true,
                "selectInterfaces", List.of("ip", "available"), "selectParentTemplates", List.of("name")));
        JsonNode items = call("item.get", Map.of("output", List.of("hostid", "key_", "lastvalue"), "monitored", true,
                "search", Map.of("key_", List.of("system.cpu.util", "vm.memory.util", "pused")), "searchByAny", true));

        Map<String, Double[]> metrics = new HashMap<>(); // hostid -> [cpu, mem, disk]
        for (JsonNode i : items) {
            String key = i.path("key_").asText();
            double v = i.path("lastvalue").asDouble();
            Double[] m = metrics.computeIfAbsent(i.path("hostid").asText(), k -> new Double[3]);
            if (key.equals("system.cpu.util")) m[0] = v;
            else if (key.startsWith("vm.memory.util")) m[1] = v;
            else if (key.contains("pused")) m[2] = m[2] == null ? v : Math.max(m[2], v); // fullest filesystem
        }
        List<HostMetrics> out = new ArrayList<>();
        for (JsonNode h : hosts) {
            JsonNode itf = h.path("interfaces").path(0);
            String os = h.path("parentTemplates").toString().contains("Windows") ? "Windows" : "Linux";
            Double[] m = metrics.getOrDefault(h.path("hostid").asText(), new Double[3]);
            out.add(new HostMetrics(h.path("name").asText(), os, itf.path("ip").asText(null),
                    "1".equals(itf.path("available").asText()), m[0], m[1], m[2], List.of()));
        }
        return out;
    }

    List<Problem> problems() {
        JsonNode triggers = call("trigger.get", Map.of("output", List.of("description", "priority", "lastchange"),
                "filter", Map.of("value", 1), "monitored", true, "expandDescription", true,
                "selectHosts", List.of("name"), "sortfield", "priority", "sortorder", "DESC", "limit", 50));
        List<Problem> out = new ArrayList<>();
        for (JsonNode t : triggers) {
            out.add(new Problem(t.path("hosts").path(0).path("name").asText(), SEVERITY[t.path("priority").asInt()],
                    t.path("description").asText(), Instant.ofEpochSecond(t.path("lastchange").asLong())));
        }
        return out;
    }
}
