package com.cybershield.backup;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

interface BackupPolicyRepository extends JpaRepository<BackupPolicy, Long> {
    List<BackupPolicy> findAllByOrderByNameAsc();
}
