package com.amdecia.api;

import com.amdecia.domain.AppUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/fmea/studies")
public class FmeaStudyController {
    private final FmeaStudyService studies;
    private final AuthController auth;
    private final AuditService audit;

    public FmeaStudyController(FmeaStudyService studies, AuthController auth, AuditService audit) {
        this.studies = studies;
        this.auth = auth;
        this.audit = audit;
    }

    @GetMapping
    public List<FmeaStudyService.StudySummary> list(HttpSession session) {
        return studies.list(auth.currentUser(session));
    }

    @GetMapping("/{id}")
    public FmeaStudyService.StudyView get(@PathVariable UUID id, HttpSession session) {
        return studies.getStudy(id, auth.currentUser(session));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FmeaStudyService.StudyView create(
            @Valid @RequestBody FmeaStudyService.StudyRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        FmeaStudyService.StudyView study = studies.create(actor, request);
        audit.record(actor.getTenant(), actor, "CREATE", "FMEA_STUDY",
                study.study().id().toString(), study.study().title(), servletRequest);
        return study;
    }

    @PostMapping("/{id}/rows")
    @ResponseStatus(HttpStatus.CREATED)
    public FmeaStudyService.RiskView addRisk(
            @PathVariable UUID id,
            @Valid @RequestBody FmeaStudyService.RiskInput request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        FmeaStudyService.RiskView row = studies.addRisk(id, actor, request);
        audit.record(actor.getTenant(), actor, "CREATE", "FMEA_RISK", row.id().toString(),
                "Risque ajouté à l'étude " + id, servletRequest);
        return row;
    }

    @PostMapping("/{id}/steps/{step}/complete")
    public FmeaStudyService.StepResult completeStep(
            @PathVariable UUID id,
            @PathVariable int step,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        FmeaStudyService.StepResult result = studies.completeStep(id, step, actor);
        if (result.issues().isEmpty()) {
            audit.record(actor.getTenant(), actor, "UPDATE", "FMEA_STUDY", id.toString(),
                    "Étape " + step + " terminée.", servletRequest);
        }
        return result;
    }
}
