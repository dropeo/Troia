package com.cybershield.backup;

import com.cybershield.config.AgentKey;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Real Veeam Agent for Windows results. The free agent has no REST API and the platform cannot reach a home PC,
 * so the machine pushes its own job results (read from the Windows event log) with the shared agent key.
 */
@RestController
@RequestMapping("/api/backup/agent-runs")
public class VeeamAgentController {

    static final int KEEP_DAYS = 90;

    public record RunReport(@NotBlank @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9._-]{0,62}") String host,
                            @NotBlank @Size(max = 100) String job,
                            @NotBlank @Pattern(regexp = "SUCCESS|WARNING|FAILED") String result,
                            @NotNull Instant finishedAt, @Min(0) Long durationSec,
                            @Size(max = 300) String details, @NotNull @Min(0) Long eventId) { }

    private final VeeamAgentRunRepository runs;
    private final AgentKey agentKey;

    public VeeamAgentController(VeeamAgentRunRepository runs, AgentKey agentKey) { this.runs = runs; this.agentKey = agentKey; }

    /** Idempotent: the reporter can resend the whole event log, each event is stored once. */
    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void report(@RequestHeader(value = "X-Agent-Key", required = false) String given, @Valid @RequestBody RunReport r) {
        agentKey.check(given);
        if (!runs.existsByHostAndEventId(r.host(), r.eventId())) runs.save(new VeeamAgentRun(r));
        runs.deleteByFinishedAtBefore(Instant.now().minus(KEEP_DAYS, ChronoUnit.DAYS));   // history retention
    }

    @GetMapping
    public List<VeeamAgentRun> latest() { return runs.findTop50ByOrderByFinishedAtDesc(); }
}
