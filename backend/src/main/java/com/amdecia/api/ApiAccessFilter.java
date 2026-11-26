package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.AppUserRepository;
import com.amdecia.domain.UserRole;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.UUID;

@Component
public class ApiAccessFilter extends OncePerRequestFilter {
    private final AppUserRepository users;
    public ApiAccessFilter(AppUserRepository users){this.users=users;}
    @Override protected boolean shouldNotFilter(HttpServletRequest request){String path=request.getRequestURI();return !path.startsWith("/api/v1/")||"OPTIONS".equalsIgnoreCase(request.getMethod())||("POST".equalsIgnoreCase(request.getMethod())&&(path.equals("/api/v1/auth/login")||path.equals("/api/v1/auth/logout")));}
    @Override protected void doFilterInternal(HttpServletRequest request,HttpServletResponse response,FilterChain chain)throws ServletException,IOException{
        HttpSession session=request.getSession(false);Object rawId=session==null?null:session.getAttribute(AuthController.SESSION_USER);AppUser user=null;
        try{if(rawId!=null)user=users.findById(UUID.fromString(rawId.toString())).filter(AppUser::isActive).orElse(null);}catch(IllegalArgumentException ignored){}
        if(user==null){problem(response,401,"Connexion requise");return;}
        String path=request.getRequestURI();boolean adminPath=path.startsWith("/api/v1/admin/");boolean isAdmin=user.getRoles().contains(UserRole.SUPERADMIN)||user.getRoles().contains(UserRole.ADMIN);
        boolean canEdit=isAdmin||user.getRoles().contains(UserRole.EDITOR)||user.getRoles().contains(UserRole.BACKOFFICE);
        if(adminPath&&!isAdmin){problem(response,403,"Accès réservé aux administrateurs");return;}
        if(!"GET".equalsIgnoreCase(request.getMethod())&&!canEdit){problem(response,403,"Votre rôle ne permet pas cette action");return;}
        chain.doFilter(request,response);
    }
    private void problem(HttpServletResponse response,int status,String detail)throws IOException{response.setStatus(status);response.setContentType("application/problem+json");response.setCharacterEncoding("UTF-8");response.getWriter().write("{\"type\":\"about:blank\",\"title\":\""+(status==401?"Unauthorized":"Forbidden")+"\",\"status\":"+status+",\"detail\":\""+detail+"\"}");}
}
