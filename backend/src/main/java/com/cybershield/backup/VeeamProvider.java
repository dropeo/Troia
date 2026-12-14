package com.cybershield.backup;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Read-only client for the Veeam Backup & Replication REST API (v12+, port 9419).
 * Uses only documented endpoints: POST /api/oauth2/token and GET /api/v1/jobs/states.
 * It never starts, stops or restores anything: those actions need explicit approval outside this app.
 * shortcut: not yet run against a real VBR server (none in the lab); verify field names on first connection.
 */
class VeeamProvider implements BackupProvider {

    private final RestClient http;
    private final String user;
    private final String password;

    VeeamProvider(String baseUrl, String apiVersion, String user, String password) {
        this.http = RestClient.builder().baseUrl(baseUrl).defaultHeader("x-api-version", apiVersion).build();
        this.user = user;
        this.password = password;
    }

    @Override public String name() { return "Veeam Backup & Replication"; }

    @Override
    public List<BackupJob> jobs() {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("grant_type", "password");
        form.add("username", user);
        form.add("password", password);
        JsonNode token = http.post().uri("/api/oauth2/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form)
                .retrieve().body(JsonNode.class);
        JsonNode states = http.get().uri("/api/v1/jobs/states")
                .header("Authorization", "Bearer " + token.path("access_token").asText())
                .retrieve().body(JsonNode.class);

        List<BackupJob> jobs = new ArrayList<>();
        for (JsonNode j : states.path("data")) {
            jobs.add(new BackupJob(j.path("name").asText(), j.path("workload").asText(null), j.path("type").asText(null),
                    null, j.path("repositoryName").asText(null), result(j.path("lastResult").asText("None")),
                    time(j, "lastRun"), null, time(j, "nextRun"), null, null, null, null));
        }
        return jobs;
    }

    private static String result(String veeam) {
        return switch (veeam) { case "Success" -> "SUCCESS"; case "Warning" -> "WARNING"; case "Failed" -> "FAILED"; default -> "NONE"; };
    }

    private static Instant time(JsonNode j, String field) {
        String v = j.path(field).asText(null);
        return v == null || v.isBlank() ? null : Instant.parse(v);
    }
}
