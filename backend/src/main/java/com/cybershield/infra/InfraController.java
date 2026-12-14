package com.cybershield.infra;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Read-only infrastructure state for any signed-in user. */
@RestController
@RequestMapping("/api/infra")
public class InfraController {
    private final InfraService service;
    public InfraController(InfraService service) { this.service = service; }

    @GetMapping
    public InfraOverview overview() { return service.overview(); }
}
