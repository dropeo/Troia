package com.cybershield.automation;

import com.cybershield.backup.BackupOverview;
import com.cybershield.backup.BackupService;
import com.cybershield.integration.IntegrationStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Automation Center API.
 * - Scripts report each run (same shared key as the C# agent); the page shows real execution history.
 * - The backup check applies the rules of automation/python/check_backups.py to the current backup state.
 * Nothing here executes commands on a server.
 */
@RestController
@RequestMapping("/api/automation")
public class AutomationController {

    static final int KEEP_DAYS = 90;

    public record RunReport(@NotBlank @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9._-]{0,62}") String host,
                            @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{1,60}") String script,
                            @NotBlank @Pattern(regexp = "full|incremental|differential|restore") String mode,
                            @Min(0) @Max(255) int exitCode, @Min(0) Integer files, @Min(0) Long bytes,
                            @DecimalMin("0") Double durationSec, @Size(max = 300) String message) { }

    /** Monitoring-style result: 0 OK, 1 WARNING, 2 CRITICAL, 3 UNKNOWN (Nagios / Zabbix convention). */
    public record CheckResult(int code, String status, String message, Instant checkedAt) { }

    private final AutomationRunRepository runs;
    private final BackupService backup;
    private final byte[] key;

    public AutomationController(AutomationRunRepository runs, BackupService backup, @Value("${app.agent.key:}") String key) {
        this.runs = runs; this.backup = backup; this.key = key.getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping("/runs")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void report(@RequestHeader(value = "X-Agent-Key", required = false) String given, @Valid @RequestBody RunReport r) {
        if (key.length == 0) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Run reporting is not enabled");
        if (given == null || !MessageDigest.isEqual(key, given.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid agent key");
        }
        runs.save(new AutomationRun(r));
        runs.deleteByAtBefore(Instant.now().minus(KEEP_DAYS, ChronoUnit.DAYS));   // history retention
    }

    @GetMapping("/runs")
    public List<AutomationRun> latest() { return runs.findTop50ByOrderByAtDesc(); }

    @PostMapping("/backup-check")
    public CheckResult backupCheck() { return evaluate(backup.overview()); }

    /** Same rules as check_backups.py: unknown source -> 3, failed job or RPO breach -> 2, warnings -> 1, else 0. */
    static CheckResult evaluate(BackupOverview o) {
        if (o.status() == IntegrationStatus.ERROR || o.status() == IntegrationStatus.DISCONNECTED) {
            return new CheckResult(3, "UNKNOWN", o.source() + ": " + o.status() + " - " + o.message(), Instant.now());
        }
        String label = o.status() == IntegrationStatus.SIMULATION ? " [SIMULATION]" : "";
        List<String> failed = o.jobs().stream().filter(j -> "FAILED".equals(j.lastResult())).map(j -> j.name()).toList();
        if (!failed.isEmpty() || o.rpoBreaches() > 0) {
            return new CheckResult(2, "CRITICAL", "CRITICAL" + label + ": failed=" + failed + " rpo_breaches=" + o.rpoBreaches(), Instant.now());
        }
        if (o.warning() > 0) return new CheckResult(1, "WARNING", "WARNING" + label + ": " + o.warning() + " job(s) with warnings", Instant.now());
        return new CheckResult(0, "OK", "OK" + label + ": " + o.jobs().size() + " jobs", Instant.now());
    }
}
