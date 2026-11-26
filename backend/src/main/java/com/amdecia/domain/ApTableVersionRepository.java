package com.amdecia.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ApTableVersionRepository extends JpaRepository<ApTableVersion, String> {
    List<ApTableVersion> findAllByOrderByCreatedAtDesc();
    List<ApTableVersion> findByActiveTrue();
}
