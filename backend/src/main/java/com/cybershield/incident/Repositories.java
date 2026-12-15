package com.cybershield.incident;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

interface IncidentRepository extends JpaRepository<Incident, Long> {
    List<Incident> findTop100ByOrderByOpenedAtDesc();
    boolean existsBySourceRefAndStatusIn(String sourceRef, Collection<Incident.Status> statuses);
}

interface IncidentEventRepository extends JpaRepository<IncidentEvent, Long> {
    List<IncidentEvent> findByIncidentIdOrderByAtAsc(Long incidentId);
}

interface OnCallRepository extends JpaRepository<OnCall, Integer> {
    List<OnCall> findAllByOrderByLevelAsc();
}
