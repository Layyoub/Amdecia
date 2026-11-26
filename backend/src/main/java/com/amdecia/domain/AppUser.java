package com.amdecia.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Entity @Table(name="app_user")
public class AppUser {
    @Id private UUID id;
    @Column(nullable=false,unique=true,length=254) private String email;
    @Column(name="display_name",nullable=false,length=160) private String displayName;
    @Column(name="password_hash",nullable=false,length=512) private String passwordHash;
    @Column(nullable=false) private boolean active=true;
    @ElementCollection(fetch=FetchType.EAGER) @CollectionTable(name="app_user_role",joinColumns=@JoinColumn(name="user_id")) @Enumerated(EnumType.STRING) @Column(name="role_name",nullable=false,length=24)
    private Set<UserRole> roles=new HashSet<>();
    @ManyToOne(fetch=FetchType.EAGER) @JoinColumn(name="tenant_id")
    private Tenant tenant;
    @Column(name="created_at",nullable=false) private Instant createdAt;
    @Column(name="updated_at",nullable=false) private Instant updatedAt;
    protected AppUser() {}
    public AppUser(String email,String displayName,String passwordHash,Set<UserRole> roles){this.id=UUID.randomUUID();this.email=email.toLowerCase().trim();this.displayName=displayName.trim();this.passwordHash=passwordHash;this.roles=new HashSet<>(roles);this.createdAt=Instant.now();this.updatedAt=this.createdAt;}
    public AppUser(String email,String displayName,String passwordHash,Set<UserRole> roles,Tenant tenant){this(email,displayName,passwordHash,roles);this.tenant=tenant;}
    @PreUpdate void touch(){updatedAt=Instant.now();}
    public UUID getId(){return id;} public String getEmail(){return email;} public String getDisplayName(){return displayName;} public String getPasswordHash(){return passwordHash;} public boolean isActive(){return active;} public Set<UserRole> getRoles(){return Set.copyOf(roles);}
    public Tenant getTenant(){return tenant;} public void setTenant(Tenant tenant){this.tenant=tenant;}
    public void update(String name,Set<UserRole> roles,Boolean active){if(name!=null&&!name.isBlank())displayName=name.trim();if(roles!=null&&!roles.isEmpty())this.roles=new HashSet<>(roles);if(active!=null)this.active=active;}
    public void setPasswordHash(String hash){passwordHash=hash;}
}
