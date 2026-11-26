package com.amdecia.api;

import com.amdecia.domain.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.UUID;

@RestController @RequestMapping("/api/v1/admin/tenants")
public class TenantController {
    private final TenantRepository tenants;private final AuthController auth;private final AuditService audit;
    public TenantController(TenantRepository tenants,AuthController auth,AuditService audit){this.tenants=tenants;this.auth=auth;this.audit=audit;}
    public record TenantView(UUID id,String name,String code,boolean active){}
    public record CreateTenant(@NotBlank String name,@NotBlank String code){}
    @GetMapping public List<TenantView> list(HttpSession session){requireSuperadmin(session);return tenants.findAll().stream().map(TenantController::view).toList();}
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public TenantView create(@Valid @RequestBody CreateTenant body,HttpSession session,HttpServletRequest request){
        AppUser actor=requireSuperadmin(session);
        if(tenants.findByCodeIgnoreCase(body.code()).isPresent())throw new ResponseStatusException(HttpStatus.CONFLICT,"Ce code d'organisation existe déjà");
        Tenant tenant=tenants.save(new Tenant(body.name(),body.code()));
        audit.record(actor.getTenant(),actor,"CREATE","TENANT",tenant.getId().toString(),"Organisation "+tenant.getName(),request);
        return view(tenant);
    }
    @PutMapping("/{id}") public TenantView update(@PathVariable UUID id,@RequestBody CreateTenant body,HttpSession session,HttpServletRequest request){
        AppUser actor=requireSuperadmin(session);Tenant tenant=tenants.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Organisation introuvable"));
        tenant.update(body.name(),true);tenant=tenants.save(tenant);
        audit.record(actor.getTenant(),actor,"UPDATE","TENANT",tenant.getId().toString(),"Organisation "+tenant.getName(),request);
        return view(tenant);
    }
    private AppUser requireSuperadmin(HttpSession session){AppUser actor=auth.currentUser(session);if(!actor.getRoles().contains(UserRole.SUPERADMIN))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Seul le superadmin peut gérer les organisations");return actor;}
    private static TenantView view(Tenant tenant){return new TenantView(tenant.getId(),tenant.getName(),tenant.getCode(),tenant.isActive());}
}
