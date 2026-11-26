package com.amdecia.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity @Table(name="synoptique")
public class Synoptique {
    @Id private UUID id;
    @ManyToOne(optional=false, fetch=FetchType.LAZY) @JoinColumn(name="article_id", nullable=false) private Article article;
    @ManyToOne(fetch=FetchType.EAGER) @JoinColumn(name="tenant_id") private Tenant tenant;
    @Column(name="form_ref",nullable=false,length=40) private String formRef="FOR-MI-014";
    @Column(nullable=false,length=160) private String title="SYNOPTIQUE DE FABRICATION";
    @Column(nullable=false,length=12) private String revision="00";
    @Column(name="revision_date") private LocalDate revisionDate;
    @Column(name="layout_mode",nullable=false,length=12) private String layoutMode="AUTO";
    @Column(nullable=false,length=20) private String status="BROUILLON";
    @Column(name="created_at",nullable=false) private Instant createdAt;
    @Column(name="updated_at",nullable=false) private Instant updatedAt;
    protected Synoptique() {}
    public Synoptique(Article article, String formRef, String title, String revision, LocalDate revisionDate, String layoutMode, String status) { this.id=UUID.randomUUID(); this.article=article; this.formRef=formRef; this.title=title; this.revision=revision; this.revisionDate=revisionDate; this.layoutMode=layoutMode; this.status=status; this.createdAt=Instant.now(); this.updatedAt=this.createdAt; }
    public Synoptique(Article article, String formRef, String title, String revision, LocalDate revisionDate, String layoutMode, String status, Tenant tenant) { this(article,formRef,title,revision,revisionDate,layoutMode,status); this.tenant=tenant; }
    @PreUpdate void touch(){ updatedAt=Instant.now(); }
    public UUID getId(){return id;} public Article getArticle(){return article;} public String getFormRef(){return formRef;} public String getTitle(){return title;} public String getRevision(){return revision;} public LocalDate getRevisionDate(){return revisionDate;} public String getLayoutMode(){return layoutMode;} public String getStatus(){return status;}
    public Tenant getTenant(){return tenant;}
    public void update(String formRef,String title,String revision,LocalDate date,String layoutMode){this.formRef=formRef;this.title=title;this.revision=revision;this.revisionDate=date;this.layoutMode=layoutMode;}
}
