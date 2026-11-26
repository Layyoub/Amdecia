package com.amdecia.api;

import com.amdecia.domain.*;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/maintenance")
public class MaintenanceController {
    private final AuthController auth;
    private final AppUserRepository users;
    private final TenantRepository tenants;
    private final ArticleRepository articles;
    private final SynoptiqueRepository synoptiques;
    private final AuditEventRepository auditEvents;
    private final DataSource dataSource;
    private final Instant startedAt = Instant.now();

    public MaintenanceController(AuthController auth,AppUserRepository users,TenantRepository tenants,
                                 ArticleRepository articles,SynoptiqueRepository synoptiques,
                                 AuditEventRepository auditEvents,DataSource dataSource){
        this.auth=auth;this.users=users;this.tenants=tenants;this.articles=articles;
        this.synoptiques=synoptiques;this.auditEvents=auditEvents;this.dataSource=dataSource;
    }

    public record MaintenanceStatus(String database,String databaseProduct,int activeUsers,
                                    int tenants,int articles,int synoptiques,int auditEvents,
                                    Instant startedAt,Instant checkedAt,long heapUsedMb,long heapMaxMb){}

    @GetMapping("/status")
    public MaintenanceStatus status(HttpSession session){
        requireSuperadmin(session);
        String database="Indisponible";
        String product="Inconnu";
        try(Connection connection=dataSource.getConnection()){
            database=connection.isValid(2)? "Disponible":"Indisponible";
            product=connection.getMetaData().getDatabaseProductName()+" "+connection.getMetaData().getDatabaseProductVersion();
        }catch(Exception ignored){}
        Runtime runtime=Runtime.getRuntime();
        long used=(runtime.totalMemory()-runtime.freeMemory())/1048576;
        long max=runtime.maxMemory()/1048576;
        return new MaintenanceStatus(database,product,(int)users.findAll().stream().filter(AppUser::isActive).count(),
                (int)tenants.count(),(int)articles.count(),(int)synoptiques.count(),
                (int)auditEvents.count(),startedAt,Instant.now(),used,max);
    }

    @GetMapping("/info")
    public Map<String,Object> info(HttpSession session){
        requireSuperadmin(session);
        Map<String,Object> info=new LinkedHashMap<>();
        info.put("javaVersion",System.getProperty("java.version"));
        info.put("javaVendor",System.getProperty("java.vendor"));
        info.put("os",System.getProperty("os.name")+" "+System.getProperty("os.version"));
        info.put("processors",Runtime.getRuntime().availableProcessors());
        info.put("timezone",System.getProperty("user.timezone"));
        info.put("profile",System.getProperty("spring.profiles.active","dev"));
        info.put("mode","Industrial quality platform");
        return info;
    }

    private void requireSuperadmin(HttpSession session){
        AppUser actor=auth.currentUser(session);
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)){
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Maintenance réservée au superadministrateur");
        }
    }
}
