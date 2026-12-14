package com.cybershield.backup;

import java.util.List;

/** Integration seam: each backup product (Veeam, lab data, later Rubrik/Kasten...) implements this. */
public interface BackupProvider {
    String name();
    /** Reads the jobs; throws when the product cannot be reached, so the caller can report ERROR. */
    List<BackupJob> jobs();
}
