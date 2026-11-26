package com.amdecia.api;

import com.amdecia.domain.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.Set;
import java.util.UUID;

@RestController @RequestMapping("/api/v1/auth")
public class AuthController {
    public static final String SESSION_USER="amdecia.userId";
    private final AppUserRepository users;private final PasswordService passwords;private final AuditService audit;
    public AuthController(AppUserRepository users,PasswordService passwords,AuditService audit){this.users=users;this.passwords=passwords;this.audit=audit;}
    public record LoginRequest(@Email @NotBlank String email,@NotBlank String password){}
    public record UserView(UUID id,String email,String displayName,Set<UserRole> roles,boolean active,UUID tenantId,String tenantName){}
    @PostMapping("/login") public UserView login(@Valid @RequestBody LoginRequest body,HttpServletRequest request){AppUser user=users.findByEmailIgnoreCase(body.email()).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Identifiants invalides"));if(!user.isActive()||!passwords.verify(body.password(),user.getPasswordHash()))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Identifiants invalides");HttpSession old=request.getSession(false);if(old!=null)old.invalidate();HttpSession session=request.getSession(true);session.setAttribute(SESSION_USER,user.getId().toString());session.setMaxInactiveInterval(8*60*60);audit.record(user.getTenant(),user,"LOGIN","SESSION",session.getId(),"Connexion réussie",request);return view(user);}
    @GetMapping("/me") public UserView me(HttpSession session){return view(currentUser(session));}
    @PostMapping("/logout") @ResponseStatus(HttpStatus.NO_CONTENT) public void logout(HttpServletRequest request){
        HttpSession session=request.getSession(false);
        if(session!=null){Object id=session.getAttribute(SESSION_USER);if(id!=null){try{AppUser user=users.findById(UUID.fromString(id.toString())).orElse(null);if(user!=null)audit.record(user.getTenant(),user,"LOGOUT","SESSION",session.getId(),"Déconnexion",request);}catch(IllegalArgumentException ignored){}}session.invalidate();}
    }
    public AppUser currentUser(HttpSession session){Object id=session.getAttribute(SESSION_USER);if(id==null)throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Connexion requise");try{return users.findById(UUID.fromString(id.toString())).filter(AppUser::isActive).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Connexion requise"));}catch(IllegalArgumentException ex){throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Connexion requise");}}
    public static UserView view(AppUser user){Tenant tenant=user.getTenant();return new UserView(user.getId(),user.getEmail(),user.getDisplayName(),user.getRoles(),user.isActive(),tenant==null?null:tenant.getId(),tenant==null?null:tenant.getName());}
}
