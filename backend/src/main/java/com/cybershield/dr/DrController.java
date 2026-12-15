package com.cybershield.dr;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/dr")
public class DrController {

    private final DrService service;

    public DrController(DrService service) { this.service = service; }

    @GetMapping
    public Map<String, List<?>> overview() {
        return Map.of("scenarios", DrScenario.CATALOG, "tests", service.history());
    }

    /** Restores are ADMIN-only and need an explicit confirm=true; the stored test row is the audit record. */
    @PostMapping("/restore-test")
    @PreAuthorize("hasRole('ADMIN')")
    public DrTest restoreTest(@RequestParam(defaultValue = "false") boolean confirm, Authentication auth) {
        if (!confirm) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confirmation required");
        return service.runRestoreTest(auth.getName());
    }

    public record ExerciseRequest(@NotBlank String scenarioId, @Min(1) @Max(86400) long durationSec,
                                  @Min(0) int stepsDone, @Size(max = 300) String notes) { }

    /** Any signed-in user can take part in an exercise; it is recorded with their name. */
    @PostMapping("/exercise")
    public DrTest exercise(@Valid @RequestBody ExerciseRequest req, Authentication auth) {
        return service.recordExercise(req.scenarioId(), req.durationSec(), req.stepsDone(), req.notes(), auth.getName());
    }
}
