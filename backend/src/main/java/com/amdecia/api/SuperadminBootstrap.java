package com.amdecia.api;

import com.amdecia.domain.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import java.util.Set;

@Component
public class SuperadminBootstrap implements ApplicationRunner {
    private final AppUserRepository users;private final PasswordService passwords;private final TenantRepository tenants;
    public SuperadminBootstrap(AppUserRepository users,PasswordService passwords,TenantRepository tenants){this.users=users;this.passwords=passwords;this.tenants=tenants;}
    @Override public void run(ApplicationArguments args){
        Tenant main=tenants.findByCodeIgnoreCase("MAIN").orElseGet(() -> tenants.save(new Tenant("Organisation principale","MAIN")));
        for(AppUser user:users.findAll()){
            if(user.getTenant()==null){user.setTenant(main);users.save(user);}
        }
        String email=System.getenv("AMDECIA_SUPERADMIN_EMAIL"),password=System.getenv("AMDECIA_SUPERADMIN_PASSWORD");
        if(email==null||email.isBlank()||password==null||password.length()<12)return;
        var existing=users.findByEmailIgnoreCase(email);
        if(existing.isPresent()){
            AppUser superadmin=existing.get();
            superadmin.update(superadmin.getDisplayName(),Set.of(UserRole.SUPERADMIN,UserRole.ADMIN,UserRole.BACKOFFICE,UserRole.EDITOR,UserRole.VIEWER),true);
            superadmin.setTenant(main);
            users.save(superadmin);
        }else{
            String name=System.getenv().getOrDefault("AMDECIA_SUPERADMIN_NAME","Super administrateur");
            users.save(new AppUser(email,name,passwords.hash(password),Set.of(UserRole.SUPERADMIN,UserRole.ADMIN,UserRole.BACKOFFICE,UserRole.EDITOR,UserRole.VIEWER),main));
        }
    }
}
