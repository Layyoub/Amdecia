package com.amdecia.domain;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;
public interface SynoptiqueRepository extends JpaRepository<Synoptique, UUID> {
    List<Synoptique> findByTenant(Tenant tenant);
}
