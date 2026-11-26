package com.amdecia.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="audit_event")
public class AuditEvent {
    @Id private UUID id;
    @ManyToOne(optional=false,fetch=FetchType.LAZY) @JoinColumn(name="tenant_id",nullable=false) private Tenant tenant;
    @ManyToOne(optional=true,fetch=FetchType.EAGER) @JoinColumn(name="actor_id") private AppUser actor;
    @Column(nullable=false,length=80) private String action;
    @Column(name="entity_type",nullable=false,length=80) private String entityType;
    @Column(name="entity_id",length=80) private String entityId;
    @Column(length=1000) private String details;
    @Column(name="ip_address",length=80) private String ipAddress;
    @Column(nullable=false) private Instant createdAt;
    protected AuditEvent() {}
    public AuditEvent(Tenant tenant,AppUser actor,String action,String entityType,String entityId,String details,String ipAddress){this.id=UUID.randomUUID();this.tenant=tenant;this.actor=actor;this.action=action;this.entityType=entityType;this.entityId=entityId;this.details=details;this.ipAddress=ipAddress;this.createdAt=Instant.now();}
    public UUID getId(){return id;} public Tenant getTenant(){return tenant;} public AppUser getActor(){return actor;} public String getAction(){return action;} public String getEntityType(){return entityType;} public String getEntityId(){return entityId;} public String getDetails(){return details;} public String getIpAddress(){return ipAddress;} public Instant getCreatedAt(){return createdAt;}
}
