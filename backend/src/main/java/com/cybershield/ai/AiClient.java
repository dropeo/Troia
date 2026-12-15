package com.cybershield.ai;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

/**
 * Calls the Python AI service (ai-service/). The browser never talks to it directly: requests go through
 * this API, so they share its JWT auth and the service key stays on the server.
 */
@Component
public class AiClient {

    private static final Logger log = LoggerFactory.getLogger(AiClient.class);
    private final RestClient http;

    public AiClient(@Value("${app.ai.url:}") String url, @Value("${app.ai.key:}") String key) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(180_000); // a local LLM on CPU needs ~1-2 min per report
        this.http = url.isBlank() ? null : RestClient.builder().baseUrl(url).requestFactory(factory)
                .defaultHeader("X-Service-Key", key).build();
    }

    public boolean configured() { return http != null; }

    JsonNode get(String path) { return call(() -> http.get().uri(path).retrieve().body(JsonNode.class)); }

    JsonNode post(String path, Map<String, String> body) {
        return call(() -> http.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class));
    }

    private JsonNode call(java.util.function.Supplier<JsonNode> request) {
        if (http == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI service not configured");
        try {
            return request.get();
        } catch (RestClientResponseException e) {
            // Pass on the service's own short message (e.g. "LLM not available"), never internals
            JsonNode detail = e.getResponseBodyAs(JsonNode.class);
            String msg = detail != null && detail.path("detail").isTextual() ? detail.path("detail").asText() : "AI service error";
            // 429 (LLM busy) stays 429 so the page can say "try again"; anything else is 503
            throw new ResponseStatusException(e.getStatusCode().value() == 429 ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.SERVICE_UNAVAILABLE, msg);
        } catch (RuntimeException e) {
            log.warn("AI service unreachable: {}", e.toString());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI service unreachable");
        }
    }
}
