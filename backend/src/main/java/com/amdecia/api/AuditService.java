package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.AuditEvent;
import com.amdecia.domain.AuditEventRepository;
import com.amdecia.domain.Tenant;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Service;

@Service
public class AuditService {
    private final AuditEventRepository events;
    public AuditService(AuditEventRepository events){this.events=events;}
    public void record(Tenant tenant,AppUser actor,String action,String entityType,String entityId,String details,HttpServletRequest request){
        if(tenant==null)return;
        String ip=request==null?null:request.getRemoteAddr();
        events.save(new AuditEvent(tenant,actor,action,entityType,entityId,details,ip));
    }
}
