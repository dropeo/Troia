package com.cybershield.backup;

import com.cybershield.audit.ChangeLogService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class BackupPolicyService {

    private final BackupPolicyRepository repository;
    private final ChangeLogService changes;

    BackupPolicyService(BackupPolicyRepository repository, ChangeLogService changes) {
        this.repository = repository; this.changes = changes;
    }

    public List<BackupPolicy> list() { return repository.findAllByOrderByNameAsc(); }

    /** Updates a policy and records before/after with the reason, in one transaction. */
    @Transactional
    public BackupPolicy update(Long id, BackupPolicyController.PolicyRequest req, String actor) {
        BackupPolicy p = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Policy not found"));
        String before = p.describe();
        p.apply(req);
        String after = p.describe();
        if (before.equals(after)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nothing changed");
        changes.record(actor, "BACKUP_POLICY", p.getName(), "UPDATE", before, after, req.reason());
        return p;
    }

    /** Example policies for a fresh install, matching the lab jobs (a typical SMB setup). */
    @Transactional
    public void seed() {
        if (repository.count() > 0) return;
        add("Domain controller", "dc01 (Windows Server 2022, system state)", BackupPolicy.Method.INCREMENTAL, BackupPolicy.Frequency.DAILY, "22:00", 14, 24, "Repo-Primary", true);
        add("File server", "fs01 (Windows Server 2019, D:\\Shares)", BackupPolicy.Method.INCREMENTAL, BackupPolicy.Frequency.DAILY, "23:00", 30, 24, "Repo-Primary", true);
        add("ERP database", "erp-db01 (PostgreSQL 16, pg_dump + WAL)", BackupPolicy.Method.FULL, BackupPolicy.Frequency.HOURLY, "00:15", 48, 1, "Repo-Primary", true);
        add("Web servers", "web01, app02 (Ubuntu / Debian, /etc /var/www)", BackupPolicy.Method.DIFFERENTIAL, BackupPolicy.Frequency.DAILY, "01:00", 7, 24, "Repo-Secondary", false);
        add("Monthly archive", "All servers, long-term retention", BackupPolicy.Method.FULL, BackupPolicy.Frequency.MONTHLY, "03:00", 12, 744, "Offsite-S3", true);
    }

    private void add(String name, String workload, BackupPolicy.Method m, BackupPolicy.Frequency f, String at,
                     int keep, int rpo, String repo, boolean immutable) {
        BackupPolicy p = new BackupPolicy(name, workload);
        p.apply(new BackupPolicyController.PolicyRequest(m, f, at, keep, rpo, repo, immutable, true, "seed"));
        repository.save(p);
    }
}
