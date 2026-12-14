package com.cybershield.dr;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DrTestRepository extends JpaRepository<DrTest, Long> {
    List<DrTest> findTop20ByOrderByExecutedAtDesc();
}
