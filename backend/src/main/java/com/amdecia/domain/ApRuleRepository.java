package com.amdecia.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ApRuleRepository extends JpaRepository<ApRule, UUID> {
    List<ApRule> findByTableVersion(String tableVersion);
}
