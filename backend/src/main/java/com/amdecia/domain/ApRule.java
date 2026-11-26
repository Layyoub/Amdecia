package com.amdecia.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.UUID;

@Entity
@Table(name = "ap_rule")
public class ApRule {
    @Id
    private UUID id;

    @Column(name = "severity_min", nullable = false)
    private int severityMin;

    @Column(name = "severity_max", nullable = false)
    private int severityMax;

    @Column(name = "occ_min", nullable = false)
    private int occMin;

    @Column(name = "occ_max", nullable = false)
    private int occMax;

    @Column(name = "det_min", nullable = false)
    private int detMin;

    @Column(name = "det_max", nullable = false)
    private int detMax;

    @Column(nullable = false, length = 1)
    private String ap;

    @Column(name = "table_version", nullable = false, length = 100)
    private String tableVersion;

    protected ApRule() {
    }

    public ApRule(int severityMin, int severityMax, int occMin, int occMax,
                  int detMin, int detMax, String ap, String tableVersion) {
        this.id = UUID.randomUUID();
        this.severityMin = severityMin;
        this.severityMax = severityMax;
        this.occMin = occMin;
        this.occMax = occMax;
        this.detMin = detMin;
        this.detMax = detMax;
        this.ap = ap;
        this.tableVersion = tableVersion;
    }

    public boolean matches(int severity, int occurrence, int detection) {
        return severity >= severityMin && severity <= severityMax
                && occurrence >= occMin && occurrence <= occMax
                && detection >= detMin && detection <= detMax;
    }

    public int getSeverityMin() { return severityMin; }
    public int getSeverityMax() { return severityMax; }
    public int getOccMin() { return occMin; }
    public int getOccMax() { return occMax; }
    public int getDetMin() { return detMin; }
    public int getDetMax() { return detMax; }
    public String getAp() { return ap; }
    public String getTableVersion() { return tableVersion; }
}
