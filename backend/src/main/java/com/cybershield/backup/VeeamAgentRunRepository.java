package com.cybershield.backup;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

interface VeeamAgentRunRepository extends JpaRepository<VeeamAgentRun, Long> {
    boolean existsByHostAndEventId(String host, Long eventId);
    List<VeeamAgentRun> findTop50ByOrderByFinishedAtDesc();
    void deleteByFinishedAtBefore(Instant cutoff);
}
