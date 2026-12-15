package com.cybershield.dr;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

/**
 * Executes a real, timed restore test inside PostgreSQL, isolated in two sandbox tables
 * (dr_sandbox, dr_backup) so production tables are never touched:
 * seed data -> back it up -> simulate an accidental DELETE -> restore -> verify a SHA-256 checksum.
 * RTO is measured from the start of the restore until integrity is verified.
 */
@Service
public class DrService {

    static final int ROWS = 5000;
    private final JdbcTemplate jdbc;
    private final DrTestRepository repo;

    public DrService(JdbcTemplate jdbc, DrTestRepository repo) {
        this.jdbc = jdbc;
        this.repo = repo;
    }

    public List<DrTest> history() { return repo.findTop20ByOrderByExecutedAtDesc(); }

    /** synchronized: two admins must not run the test on the same sandbox at the same time. */
    public synchronized DrTest runRestoreTest(String user) {
        DrScenario scenario = DrScenario.CATALOG.get(0);

        // 1. Sandbox with known data (identifiers are constants, nothing user-supplied reaches SQL)
        jdbc.execute("DROP TABLE IF EXISTS dr_sandbox");
        jdbc.execute("CREATE TABLE dr_sandbox (id BIGINT PRIMARY KEY, payload VARCHAR(100) NOT NULL)");
        List<Object[]> rows = new ArrayList<>(ROWS);
        for (long i = 1; i <= ROWS; i++) rows.add(new Object[]{i, "record-" + i + "-" + Long.toHexString(i * 2654435761L)});
        jdbc.batchUpdate("INSERT INTO dr_sandbox (id, payload) VALUES (?, ?)", rows);

        // 2. Backup (logical copy) and its checksum
        jdbc.execute("DROP TABLE IF EXISTS dr_backup");
        jdbc.execute("CREATE TABLE dr_backup AS SELECT * FROM dr_sandbox");
        String before = checksum("dr_backup");
        long backupAt = System.currentTimeMillis();

        // 3. Incident: every record deleted by mistake
        jdbc.update("DELETE FROM dr_sandbox");
        long lossSec = (System.currentTimeMillis() - backupAt) / 1000; // data written after the backup would be lost

        // 4. Restore + verify, timed
        long start = System.nanoTime();
        int restored = jdbc.update("INSERT INTO dr_sandbox (id, payload) SELECT id, payload FROM dr_backup");
        boolean ok = before.equals(checksum("dr_sandbox"));
        long rtoMs = (System.nanoTime() - start) / 1_000_000;

        return repo.save(new DrTest(scenario.name(), DrTest.Mode.REAL, scenario.targetRtoMin() * 60, rtoMs, lossSec,
                restored, ok, user, "PostgreSQL table-level restore of " + ROWS + " rows, SHA-256 verified"));
    }

    private String checksum(String table) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            jdbc.query("SELECT id, payload FROM " + table + " ORDER BY id",
                    rs -> { sha.update((rs.getLong(1) + ":" + rs.getString(2) + "\n").getBytes(StandardCharsets.UTF_8)); });
            return HexFormat.of().formatHex(sha.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * Records a tabletop / walkthrough exercise of a runbook. Nothing is restored, so it is stored as SIMULATED:
     * the value is the measured time against the RTO and whether every step was completed.
     */
    public DrTest recordExercise(String scenarioId, long durationSec, int stepsDone, String notes, String user) {
        DrScenario sc = DrScenario.CATALOG.stream().filter(x -> x.id().equals(scenarioId)).findFirst()
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND, "Unknown scenario"));
        int total = sc.runbook().size();
        if (stepsDone < 0 || stepsDone > total) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Invalid number of steps");
        }
        String details = "Exercise: " + stepsDone + "/" + total + " runbook steps completed" + (notes == null || notes.isBlank() ? "" : ". Notes: " + notes);
        return repo.save(new DrTest(sc.name(), DrTest.Mode.SIMULATED, sc.targetRtoMin() * 60, durationSec * 1000, 0, 0,
                stepsDone == total, user, details.length() > 500 ? details.substring(0, 500) : details));
    }
}
