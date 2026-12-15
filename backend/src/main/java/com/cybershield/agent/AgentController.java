package com.cybershield.agent;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

/**
 * Receives metrics from the C# monitoring agent. The agent has no user account: it authenticates with the
 * shared AGENT_KEY header. Without AGENT_KEY configured the endpoint is closed.
 */
@RestController
@RequestMapping("/api/agents")
public class AgentController {

    static final int MAX_HOSTS = 20;

    public record ServiceState(@NotBlank @Size(max = 60) String name, boolean running) { }
    public record ReportRequest(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9._-]{0,62}") String hostname,
            @Size(max = 100) String os, @Size(max = 45) String ip,
            @DecimalMin("0") @DecimalMax("100") Double cpuPct, @DecimalMin("0") @DecimalMax("100") Double memPct,
            @DecimalMin("0") @DecimalMax("100") Double diskPct, @DecimalMin("0") Double uptimeHours,
            @NotNull @Size(max = 20) List<@Valid ServiceState> services) { }

    private final AgentReportRepository repository;
    private final byte[] key;

    public AgentController(AgentReportRepository repository, @Value("${app.agent.key:}") String key) {
        this.repository = repository;
        this.key = key.getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping("/report")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void report(@RequestHeader(value = "X-Agent-Key", required = false) String given, @Valid @RequestBody ReportRequest req) {
        if (key.length == 0) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Agent reporting is not enabled");
        if (given == null || !MessageDigest.isEqual(key, given.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid agent key");
        }
        AgentReport row = repository.findById(req.hostname()).orElse(null);
        if (row == null) {
            if (repository.count() >= MAX_HOSTS) throw new ResponseStatusException(HttpStatus.CONFLICT, "Host limit reached");
            row = new AgentReport(req.hostname());
        }
        row.update(req);
        repository.save(row);
    }
}
