package com.amdecia.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "ap_table_version")
public class ApTableVersion {
    @Id
    @Column(length = 100)
    private String version;

    @Column(nullable = false, length = 500)
    private String source;

    @Column(name = "verification_status", nullable = false, length = 20)
    private String verificationStatus;

    @Column(nullable = false)
    private boolean active;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected ApTableVersion() {
    }

    public ApTableVersion(String version, String source, String verificationStatus, boolean active) {
        this.version = version;
        this.source = source;
        this.verificationStatus = verificationStatus;
        this.active = active;
        this.createdAt = Instant.now();
    }

    public String getVersion() { return version; }
    public String getSource() { return source; }
    public String getVerificationStatus() { return verificationStatus; }
    public boolean isActive() { return active; }
    public Instant getCreatedAt() { return createdAt; }

    public void setActive(boolean active) { this.active = active; }
}
