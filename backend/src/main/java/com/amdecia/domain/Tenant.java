package com.amdecia.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="tenant")
public class Tenant {
    @Id private UUID id;
    @Column(nullable=false,unique=true,length=180) private String name;
    @Column(nullable=false,unique=true,length=80) private String code;
    @Column(nullable=false) private boolean active=true;
    @Column(name="created_at",nullable=false) private Instant createdAt;
    protected Tenant() {}
    public Tenant(String name,String code){this.id=UUID.randomUUID();this.name=name.trim();this.code=code.trim().toUpperCase().replace(' ','-');this.createdAt=Instant.now();}
    public UUID getId(){return id;} public String getName(){return name;} public String getCode(){return code;} public boolean isActive(){return active;}
    public void update(String name,Boolean active){if(name!=null&&!name.isBlank())this.name=name.trim();if(active!=null)this.active=active;}
}
