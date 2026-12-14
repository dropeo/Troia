package com.cybershield.backup;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Read-only: any signed-in user can see backup state; nothing here can change a job. */
@RestController
@RequestMapping("/api/backup")
public class BackupController {

    private final BackupService service;

    public BackupController(BackupService service) { this.service = service; }

    @GetMapping
    public BackupOverview overview() { return service.overview(); }
}
