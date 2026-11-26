package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.AuditEvent;
import com.amdecia.domain.AuditEventRepository;
import com.amdecia.domain.UserRole;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController @RequestMapping("/api/v1/admin/audit")
public class AuditController {
    private final AuditEventRepository events;private final AuthController auth;
    public AuditController(AuditEventRepository events,AuthController auth){this.events=events;this.auth=auth;}
    public record AuditView(UUID id,String actorName,String actorEmail,String action,String entityType,String entityId,String details,String ipAddress,Instant createdAt){}
    @GetMapping public List<AuditView> list(HttpSession session){
        AppUser actor=auth.currentUser(session);
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&!actor.getRoles().contains(UserRole.ADMIN))throw new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,"Accès réservé au back-office");
        if(actor.getRoles().contains(UserRole.SUPERADMIN))return events.findAll().stream().sorted((a,b)->b.getCreatedAt().compareTo(a.getCreatedAt())).map(AuditController::view).toList();
        return events.findByTenantOrderByCreatedAtDesc(actor.getTenant()).stream().map(AuditController::view).toList();
    }
    @GetMapping("/export")
    public ResponseEntity<byte[]> export(HttpSession session){
        AppUser actor=auth.currentUser(session);
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&!actor.getRoles().contains(UserRole.ADMIN))throw new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN,"Accès réservé au back-office");
        List<AuditEvent> source=actor.getRoles().contains(UserRole.SUPERADMIN)?events.findAll():events.findByTenantOrderByCreatedAtDesc(actor.getTenant());
        StringBuilder csv=new StringBuilder("Date;Action;Entite;Identifiant;Utilisateur;Adresse IP;Details\n");
        for(AuditEvent event:source){
            AppUser eventActor=event.getActor();
            csv.append(csv(event.getCreatedAt()==null?"":event.getCreatedAt().toString())).append(';')
               .append(csv(event.getAction())).append(';').append(csv(event.getEntityType())).append(';')
               .append(csv(event.getEntityId())).append(';').append(csv(eventActor==null?"Systeme":eventActor.getEmail())).append(';')
               .append(csv(event.getIpAddress())).append(';').append(csv(event.getDetails())).append('\n');
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\"journal-amdecia.csv\"").contentType(MediaType.parseMediaType("text/csv;charset=UTF-8")).body(csv.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
    private static String csv(Object value){if(value==null)return "";return value.toString().replace("\"","\"\"").replace("\r"," ").replace("\n"," ").replace(";"," , "); }
    private static AuditView view(AuditEvent event){
        AppUser actor=event.getActor();
        return new AuditView(event.getId(),actor==null?null:actor.getDisplayName(),actor==null?null:actor.getEmail(),event.getAction(),event.getEntityType(),event.getEntityId(),event.getDetails(),event.getIpAddress(),event.getCreatedAt());
    }
}
