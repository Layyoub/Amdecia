package com.amdecia.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SurveillancePlanRepository extends JpaRepository<SurveillancePlan, UUID> {
    List<SurveillancePlan> findByTenantOrderByUpdatedAtDesc(Tenant tenant);
    java.util.Optional<SurveillancePlan> findBySourceFmeaStudyId(UUID sourceFmeaStudyId);
}
