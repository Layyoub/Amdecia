package com.amdecia.api;

import com.amdecia.domain.*;
import jakarta.servlet.http.HttpSession;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@RestController @RequestMapping("/api/v1/admin")
public class AdminUsersController {
    private final AppUserRepository users;private final PasswordService passwords;private final AuthController auth;private final TenantRepository tenants;private final AuditService audit;
    public AdminUsersController(AppUserRepository users,PasswordService passwords,AuthController auth,TenantRepository tenants,AuditService audit){this.users=users;this.passwords=passwords;this.auth=auth;this.tenants=tenants;this.audit=audit;}
    public record CreateUser(@Email @NotBlank String email,@NotBlank String displayName,@NotBlank @Size(min=12,max=200) String password,Set<UserRole> roles,UUID tenantId){}
    public record UpdateUser(String displayName,Set<UserRole> roles,Boolean active,UUID tenantId){}
    @GetMapping("/roles") public List<UserRole> roles(HttpSession session){requireAdmin(session);return List.of(UserRole.values());}
    @GetMapping("/users") public List<AuthController.UserView> list(HttpSession session){AppUser actor=requireAdmin(session);return users.findAll().stream().filter(u->actor.getRoles().contains(UserRole.SUPERADMIN)||u.getTenant()!=null&&actor.getTenant()!=null&&u.getTenant().getId().equals(actor.getTenant().getId())).map(AuthController::view).toList();}
    @PostMapping("/users") @ResponseStatus(HttpStatus.CREATED) public AuthController.UserView create(@Valid @RequestBody CreateUser body,HttpSession session,HttpServletRequest request){
        AppUser actor=requireAdmin(session);
        if(users.findByEmailIgnoreCase(body.email()).isPresent())throw new ResponseStatusException(HttpStatus.CONFLICT,"Cette adresse e-mail existe déjà");
        Set<UserRole> roles=body.roles()==null||body.roles().isEmpty()?Set.of(UserRole.BACKOFFICE):body.roles();
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&(roles.contains(UserRole.SUPERADMIN)||roles.contains(UserRole.ADMIN)))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Seul un superadmin peut attribuer ce rôle");
        Tenant tenant=actor.getTenant();
        if(actor.getRoles().contains(UserRole.SUPERADMIN)&&body.tenantId()!=null)tenant=tenants.findById(body.tenantId()).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Organisation introuvable"));
        AppUser created=users.save(new AppUser(body.email(),body.displayName(),passwords.hash(body.password()),roles,tenant));
        audit.record(tenant,actor,"CREATE","USER",created.getId().toString(),"Utilisateur "+created.getEmail(),request);
        return AuthController.view(created);
    }
    @PutMapping("/users/{id}") public AuthController.UserView update(@PathVariable UUID id,@RequestBody UpdateUser body,HttpSession session,HttpServletRequest request){
        AppUser actor=requireAdmin(session),target=find(id);
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&target.getTenant()!=null&&actor.getTenant()!=null&&!target.getTenant().getId().equals(actor.getTenant().getId()))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Utilisateur hors de votre organisation");
        Set<UserRole> roles=body.roles();boolean actorIsSuperadmin=actor.getRoles().contains(UserRole.SUPERADMIN);boolean targetIsAdmin=target.getRoles().contains(UserRole.SUPERADMIN)||target.getRoles().contains(UserRole.ADMIN);
        if(!actorIsSuperadmin&&targetIsAdmin)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Seul un superadmin peut modifier un administrateur");
        if(roles!=null&&!actorIsSuperadmin&&(roles.contains(UserRole.SUPERADMIN)||roles.contains(UserRole.ADMIN)))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Seul un superadmin peut attribuer ce rôle");
        if(!actorIsSuperadmin&&actor.getId().equals(target.getId()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Seul un superadmin peut modifier votre propre accès");
        boolean removesAdmin=targetIsAdmin&&(Boolean.FALSE.equals(body.active())||roles!=null&&!roles.contains(UserRole.ADMIN)&&!roles.contains(UserRole.SUPERADMIN));
        if(removesAdmin&&users.findAll().stream().filter(u->u.isActive()&&(u.getRoles().contains(UserRole.SUPERADMIN)||u.getRoles().contains(UserRole.ADMIN))).count()<2)throw new ResponseStatusException(HttpStatus.CONFLICT,"Impossible de désactiver le dernier administrateur");
        target.update(body.displayName(),roles,body.active());
        if(actorIsSuperadmin&&body.tenantId()!=null)target.setTenant(tenants.findById(body.tenantId()).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Organisation introuvable")));
        target=users.save(target);
        audit.record(target.getTenant(),actor,"UPDATE","USER",target.getId().toString(),"Utilisateur "+target.getEmail(),request);
        return AuthController.view(target);
    }
    @DeleteMapping("/users/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable UUID id,HttpSession session,HttpServletRequest request){
        AppUser actor=requireAdmin(session),target=find(id);
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&target.getTenant()!=null&&actor.getTenant()!=null&&!target.getTenant().getId().equals(actor.getTenant().getId()))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Utilisateur hors de votre organisation");
        boolean actorIsSuperadmin=actor.getRoles().contains(UserRole.SUPERADMIN),targetIsAdmin=target.getRoles().contains(UserRole.SUPERADMIN)||target.getRoles().contains(UserRole.ADMIN);
        if(actor.getId().equals(target.getId()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Vous ne pouvez pas supprimer votre propre compte");
        if(targetIsAdmin&&!actorIsSuperadmin)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Seul un superadmin peut supprimer un administrateur");
        if(targetIsAdmin&&users.findAll().stream().filter(u->u.isActive()&&(u.getRoles().contains(UserRole.SUPERADMIN)||u.getRoles().contains(UserRole.ADMIN))).count()<2)throw new ResponseStatusException(HttpStatus.CONFLICT,"Impossible de supprimer le dernier administrateur");
        users.delete(target);audit.record(target.getTenant(),actor,"DELETE","USER",target.getId().toString(),"Utilisateur "+target.getEmail(),request);
    }
    private AppUser find(UUID id){return users.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Utilisateur introuvable"));}
    private AppUser requireAdmin(HttpSession session){AppUser actor=auth.currentUser(session);if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&!actor.getRoles().contains(UserRole.ADMIN))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Accès réservé au back-office");return actor;}
}
