package com.amdecia.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "surveillance_plan")
public class SurveillancePlan {
    @Id
    private UUID id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(name = "tenant_id", nullable = false)
    private Tenant tenant;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(name = "created_by", nullable = false)
    private AppUser createdBy;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(name = "updated_by", nullable = false)
    private AppUser updatedBy;

    @Column(name = "plan_number", nullable = false, length = 240)
    private String planNumber;

    @Column(name = "form_reference", nullable = false, length = 80)
    private String formReference;

    @Column(name = "article_reference", nullable = false, length = 240)
    private String articleReference;

    @Column(name = "article_designation", nullable = false, length = 500)
    private String articleDesignation;

    @Column(nullable = false, length = 40)
    private String revision;

    @Column(name = "revision_date")
    private LocalDate revisionDate;

    @Column(name = "cover_data", nullable = false, length = 1_000_000)
    private String coverData;

    @Column(name = "history_data", nullable = false, length = 1_000_000)
    private String historyData;

    @Column(name = "rows_data", nullable = false, length = 1_000_000)
    private String rowsData;

    @Column(name = "source_fmea_study_id")
    private UUID sourceFmeaStudyId;

    @Column(name = "source_fmea_revision", length = 40)
    private String sourceFmeaRevision;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SurveillancePlan() {
    }

    public SurveillancePlan(
            Tenant tenant,
            AppUser actor,
            String planNumber,
            String formReference,
            String articleReference,
            String articleDesignation,
            String revision,
            LocalDate revisionDate,
            String coverData,
            String historyData,
            String rowsData) {
        this.id = UUID.randomUUID();
        this.tenant = tenant;
        this.createdBy = actor;
        this.updatedBy = actor;
        this.createdAt = Instant.now();
        update(planNumber, formReference, articleReference, articleDesignation, revision,
                revisionDate, coverData, historyData, rowsData, actor);
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public void update(
            String planNumber,
            String formReference,
            String articleReference,
            String articleDesignation,
            String revision,
            LocalDate revisionDate,
            String coverData,
            String historyData,
            String rowsData,
            AppUser actor) {
        this.planNumber = planNumber;
        this.formReference = formReference;
        this.articleReference = articleReference;
        this.articleDesignation = articleDesignation;
        this.revision = revision;
        this.revisionDate = revisionDate;
        this.coverData = coverData;
        this.historyData = historyData;
        this.rowsData = rowsData;
        this.updatedBy = actor;
        this.updatedAt = Instant.now();
    }

    public void setFmeaSource(UUID studyId, String fmeaRevision) {
        this.sourceFmeaStudyId = studyId;
        this.sourceFmeaRevision = fmeaRevision;
    }

    public UUID getId() { return id; }
    public Tenant getTenant() { return tenant; }
    public AppUser getCreatedBy() { return createdBy; }
    public AppUser getUpdatedBy() { return updatedBy; }
    public String getPlanNumber() { return planNumber; }
    public String getFormReference() { return formReference; }
    public String getArticleReference() { return articleReference; }
    public String getArticleDesignation() { return articleDesignation; }
    public String getRevision() { return revision; }
    public LocalDate getRevisionDate() { return revisionDate; }
    public String getCoverData() { return coverData; }
    public String getHistoryData() { return historyData; }
    public String getRowsData() { return rowsData; }
    public UUID getSourceFmeaStudyId() { return sourceFmeaStudyId; }
    public String getSourceFmeaRevision() { return sourceFmeaRevision; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
