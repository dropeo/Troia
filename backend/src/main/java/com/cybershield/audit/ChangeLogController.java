package com.cybershield.audit;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Read-only change history; there is no endpoint to edit or delete it. */
@RestController
@RequestMapping("/api/changes")
public class ChangeLogController {

    private final ChangeLogService service;

    public ChangeLogController(ChangeLogService service) { this.service = service; }

    @GetMapping
    public List<ChangeLog> latest() { return service.latest(); }
}
