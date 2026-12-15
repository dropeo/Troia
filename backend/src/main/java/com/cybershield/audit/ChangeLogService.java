package com.cybershield.audit;

import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ChangeLogService {

    private final ChangeLogRepository repository;

    public ChangeLogService(ChangeLogRepository repository) { this.repository = repository; }

    /** Called inside the caller's transaction, so the change and its record commit together or not at all. */
    public void record(String actor, String area, String target, String action, String before, String after, String reason) {
        repository.save(new ChangeLog(actor, area, target, action, before, after, reason));
    }

    public List<ChangeLog> latest() { return repository.findTop200ByOrderByAtDesc(); }
}
