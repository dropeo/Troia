package com.cybershield.automation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

interface AutomationRunRepository extends JpaRepository<AutomationRun, Long> {
    List<AutomationRun> findTop50ByOrderByAtDesc();
    void deleteByAtBefore(Instant cutoff);
}
