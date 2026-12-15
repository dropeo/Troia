package com.cybershield.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Shared AGENT_KEY check for machine clients (C# agent, scripts, Veeam Agent reporter), which have no user account.
 * Without AGENT_KEY configured every machine endpoint is closed.
 */
@Component
public class AgentKey {

    private final byte[] key;

    public AgentKey(@Value("${app.agent.key:}") String key) { this.key = key.getBytes(StandardCharsets.UTF_8); }

    /** 503 when no key is configured, 401 when the X-Agent-Key header is missing or wrong (constant-time compare). */
    public void check(String given) {
        if (key.length == 0) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Agent reporting is not enabled");
        if (given == null || !MessageDigest.isEqual(key, given.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid agent key");
        }
    }
}
