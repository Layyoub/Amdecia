package com.amdecia.api;

import com.amdecia.domain.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController @RequestMapping("/api/v1")
public class ApiController {
    private final ArticleRepository articles;
    private final SynoptiqueRepository synoptiques;
    private final AuthController auth;
    private final AuditService audit;

    public ApiController(ArticleRepository articles,SynoptiqueRepository synoptiques,AuthController auth,AuditService audit){
        this.articles=articles;this.synoptiques=synoptiques;this.auth=auth;this.audit=audit;
    }

    public record ArticleRequest(@NotBlank String reference,@NotBlank String designation,String client){}
    public record ArticleView(UUID id,String reference,String designation,String client){}
    public record SynoptiqueRequest(UUID articleId,String formRef,String title,String revision,LocalDate revisionDate,String layoutMode,String status){}
    public record SynoptiqueView(UUID id,ArticleView article,String formRef,String title,String revision,LocalDate revisionDate,String layoutMode,String status){}

    @GetMapping("/articles") public List<ArticleView> listArticles(HttpSession session){
        AppUser actor=auth.currentUser(session);
        return visibleArticles(actor).stream().map(ApiController::view).toList();
    }

    @PostMapping("/articles") @ResponseStatus(HttpStatus.CREATED) public ArticleView createArticle(@Valid @RequestBody ArticleRequest r,HttpSession session,HttpServletRequest request){
        AppUser actor=auth.currentUser(session);
        Article created=articles.save(new Article(r.reference().trim().toUpperCase(),r.designation().trim(),r.client(),actor.getTenant()));
        audit.record(actor.getTenant(),actor,"CREATE","ARTICLE",created.getId().toString(),"Article "+created.getReference(),request);
        return view(created);
    }

    @GetMapping("/synoptiques") public List<SynoptiqueView> listSynoptiques(HttpSession session){
        AppUser actor=auth.currentUser(session);
        return visibleSynoptiques(actor).stream().map(ApiController::view).toList();
    }

    @GetMapping("/synoptiques/{id}") public SynoptiqueView getSynoptique(@PathVariable UUID id,HttpSession session){
        return view(findSynoptique(id,auth.currentUser(session)));
    }

    @PostMapping("/synoptiques") @ResponseStatus(HttpStatus.CREATED) public SynoptiqueView createSynoptique(@Valid @RequestBody SynoptiqueRequest r,HttpSession session,HttpServletRequest request){
        AppUser actor=auth.currentUser(session);
        Article article=findArticle(r.articleId(),actor);
        Synoptique created=synoptiques.save(new Synoptique(article,or(r.formRef(),"FOR-MI-014"),or(r.title(),"SYNOPTIQUE DE FABRICATION"),or(r.revision(),"00"),r.revisionDate(),or(r.layoutMode(),"AUTO"),or(r.status(),"BROUILLON"),actor.getTenant()));
        audit.record(actor.getTenant(),actor,"CREATE","SYNOPTIQUE",created.getId().toString(),"Synoptique "+created.getRevision(),request);
        return view(created);
    }

    @PutMapping("/synoptiques/{id}") public SynoptiqueView update(@PathVariable UUID id,@RequestBody SynoptiqueRequest r,HttpSession session,HttpServletRequest request){
        AppUser actor=auth.currentUser(session);
        Synoptique synoptique=findSynoptique(id,actor);
        synoptique.update(or(r.formRef(),synoptique.getFormRef()),or(r.title(),synoptique.getTitle()),or(r.revision(),synoptique.getRevision()),r.revisionDate(),or(r.layoutMode(),synoptique.getLayoutMode()));
        Synoptique saved=synoptiques.save(synoptique);
        audit.record(actor.getTenant(),actor,"UPDATE","SYNOPTIQUE",saved.getId().toString(),"Révision "+saved.getRevision(),request);
        return view(saved);
    }

    @DeleteMapping("/synoptiques/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable UUID id,HttpSession session,HttpServletRequest request){
        AppUser actor=auth.currentUser(session);
        Synoptique synoptique=findSynoptique(id,actor);
        synoptiques.delete(synoptique);
        audit.record(actor.getTenant(),actor,"DELETE","SYNOPTIQUE",id.toString(),"Synoptique supprimé",request);
    }

    private List<Article> visibleArticles(AppUser actor){
        if(actor.getRoles().contains(UserRole.SUPERADMIN))return articles.findAll();
        return actor.getTenant()==null?List.of():articles.findByTenant(actor.getTenant());
    }
    private List<Synoptique> visibleSynoptiques(AppUser actor){
        if(actor.getRoles().contains(UserRole.SUPERADMIN))return synoptiques.findAll();
        return actor.getTenant()==null?List.of():synoptiques.findByTenant(actor.getTenant());
    }
    private Article findArticle(UUID id,AppUser actor){
        Article article=articles.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Article introuvable"));
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&!sameTenant(article.getTenant(),actor.getTenant()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Article introuvable");
        return article;
    }
    private Synoptique findSynoptique(UUID id,AppUser actor){
        Synoptique synoptique=synoptiques.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Synoptique introuvable"));
        if(!actor.getRoles().contains(UserRole.SUPERADMIN)&&!sameTenant(synoptique.getTenant(),actor.getTenant()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Synoptique introuvable");
        return synoptique;
    }
    private boolean sameTenant(Tenant left,Tenant right){return left!=null&&right!=null&&left.getId().equals(right.getId());}
    private static String or(String value,String fallback){return value==null||value.isBlank()?fallback:value;}
    private static ArticleView view(Article article){return new ArticleView(article.getId(),article.getReference(),article.getDesignation(),article.getClient());}
    private static SynoptiqueView view(Synoptique synoptique){return new SynoptiqueView(synoptique.getId(),view(synoptique.getArticle()),synoptique.getFormRef(),synoptique.getTitle(),synoptique.getRevision(),synoptique.getRevisionDate(),synoptique.getLayoutMode(),synoptique.getStatus());}
}
