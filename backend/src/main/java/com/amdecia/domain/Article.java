package com.amdecia.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="article")
public class Article {
    @Id private UUID id;
    @Column(nullable=false, length=120) private String reference;
    @Column(nullable=false, length=240) private String designation;
    @Column(length=180) private String client;
    @ManyToOne(fetch=FetchType.EAGER) @JoinColumn(name="tenant_id")
    private Tenant tenant;
    @Column(name="created_at", nullable=false) private Instant createdAt;
    @Column(name="updated_at", nullable=false) private Instant updatedAt;
    protected Article() {}
    public Article(String reference, String designation, String client) { this.id=UUID.randomUUID(); this.reference=reference; this.designation=designation; this.client=client; this.createdAt=Instant.now(); this.updatedAt=this.createdAt; }
    public Article(String reference, String designation, String client, Tenant tenant) { this(reference,designation,client); this.tenant=tenant; }
    @PreUpdate void touch(){ updatedAt=Instant.now(); }
    public UUID getId(){return id;} public String getReference(){return reference;} public String getDesignation(){return designation;} public String getClient(){return client;}
    public Tenant getTenant(){return tenant;}
}
