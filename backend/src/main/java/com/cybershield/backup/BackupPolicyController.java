package com.cybershield.backup;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Backup policies: everyone reads, only ADMIN changes, and every change needs a reason (change control). */
@RestController
@RequestMapping("/api/backup/policies")
public class BackupPolicyController {

    public record PolicyRequest(
            @NotNull BackupPolicy.Method method, @NotNull BackupPolicy.Frequency frequency,
            @NotNull @Pattern(regexp = "([01]\\d|2[0-3]):[0-5]\\d") String runAt,
            @Min(1) @Max(365) int retentionPoints, @Min(1) @Max(744) int rpoHours,
            @NotBlank @Size(max = 80) String repository, boolean immutableCopy, boolean enabled,
            @NotBlank @Size(max = 300) String reason) { }

    private final BackupPolicyService service;

    public BackupPolicyController(BackupPolicyService service) { this.service = service; }

    @GetMapping
    public List<BackupPolicy> list() { return service.list(); }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public BackupPolicy update(@PathVariable Long id, @Valid @RequestBody PolicyRequest req, Authentication auth) {
        return service.update(id, req, auth.getName());
    }
}
