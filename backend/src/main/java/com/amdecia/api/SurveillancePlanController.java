package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.SurveillancePlan;
import com.amdecia.domain.SurveillancePlanRepository;
import com.amdecia.domain.Tenant;
import com.amdecia.domain.UserRole;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/surveillance-plans")
public class SurveillancePlanController {
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};
    private static final TypeReference<List<Map<String, Object>>> ROWS_TYPE = new TypeReference<>() {};

    private final SurveillancePlanRepository plans;
    private final AuthController auth;
    private final AuditService audit;
    private final ObjectMapper objectMapper;

    public SurveillancePlanController(
            SurveillancePlanRepository plans,
            AuthController auth,
            AuditService audit,
            ObjectMapper objectMapper) {
        this.plans = plans;
        this.auth = auth;
        this.audit = audit;
        this.objectMapper = objectMapper;
    }

    public record PlanRequest(
            String planNumber,
            String formReference,
            String articleReference,
            String articleDesignation,
            String revision,
            LocalDate revisionDate,
            @NotNull Map<String, Object> cover,
            @NotNull List<Map<String, Object>> history,
            @NotNull List<Map<String, Object>> rows) {
    }

    public record PlanView(
            UUID id,
            String planNumber,
            String formReference,
            String articleReference,
            String articleDesignation,
            String revision,
            LocalDate revisionDate,
            Map<String, Object> cover,
            List<Map<String, Object>> history,
            List<Map<String, Object>> rows,
            UUID sourceFmeaStudyId,
            String sourceFmeaRevision,
            String createdBy,
            String updatedBy,
            Instant createdAt,
            Instant updatedAt) {
    }

    @GetMapping
    public List<PlanView> list(HttpSession session) {
        AppUser actor = auth.currentUser(session);
        List<SurveillancePlan> visible;
        if (actor.getRoles().contains(UserRole.SUPERADMIN)) {
            visible = plans.findAll();
        } else if (actor.getTenant() == null) {
            visible = List.of();
        } else {
            visible = plans.findByTenantOrderByUpdatedAtDesc(actor.getTenant());
        }
        return visible.stream().map(this::view).toList();
    }

    @GetMapping("/{id}")
    public PlanView get(@PathVariable UUID id, HttpSession session) {
        AppUser actor = auth.currentUser(session);
        return view(findVisiblePlan(id, actor));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PlanView create(
            @Valid @RequestBody PlanRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        if (actor.getTenant() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Aucune organisation active");
        }
        validateRows(request.rows());
        SurveillancePlan created = plans.save(toEntity(request, actor.getTenant(), actor));
        audit.record(actor.getTenant(), actor, "CREATE", "SURVEILLANCE_PLAN",
                created.getId().toString(), "Plan " + created.getPlanNumber(), servletRequest);
        return view(created);
    }

    @PutMapping("/{id}")
    public PlanView update(
            @PathVariable UUID id,
            @Valid @RequestBody PlanRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        validateRows(request.rows());
        SurveillancePlan plan = findVisiblePlan(id, actor);
        plan.update(
                valueOrEmpty(request.planNumber()),
                valueOrEmpty(request.formReference()),
                valueOrEmpty(request.articleReference()),
                valueOrEmpty(request.articleDesignation()),
                valueOrEmpty(request.revision()),
                request.revisionDate(),
                json(request.cover()),
                json(request.history()),
                json(request.rows()),
                actor);
        SurveillancePlan saved = plans.save(plan);
        audit.record(actor.getTenant(), actor, "UPDATE", "SURVEILLANCE_PLAN",
                saved.getId().toString(), "Plan " + saved.getPlanNumber(), servletRequest);
        return view(saved);
    }

    private void validateRows(List<Map<String, Object>> rows) {
        if (rows.size() > 500) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un plan ne peut contenir plus de 500 lignes");
        }
    }

    private SurveillancePlan toEntity(PlanRequest request, Tenant tenant, AppUser actor) {
        return new SurveillancePlan(
                tenant,
                actor,
                valueOrEmpty(request.planNumber()),
                valueOrEmpty(request.formReference()),
                valueOrEmpty(request.articleReference()),
                valueOrEmpty(request.articleDesignation()),
                valueOrEmpty(request.revision()),
                request.revisionDate(),
                json(request.cover()),
                json(request.history()),
                json(request.rows()));
    }

    private SurveillancePlan findVisiblePlan(UUID id, AppUser actor) {
        SurveillancePlan plan = plans.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan introuvable"));
        if (!actor.getRoles().contains(UserRole.SUPERADMIN) && !sameTenant(plan.getTenant(), actor.getTenant())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan introuvable");
        }
        return plan;
    }

    private boolean sameTenant(Tenant left, Tenant right) {
        return left != null && right != null && left.getId().equals(right.getId());
    }

    private PlanView view(SurveillancePlan plan) {
        return new PlanView(
                plan.getId(),
                plan.getPlanNumber(),
                plan.getFormReference(),
                plan.getArticleReference(),
                plan.getArticleDesignation(),
                plan.getRevision(),
                plan.getRevisionDate(),
                readJson(plan.getCoverData(), MAP_TYPE),
                readJson(plan.getHistoryData(), ROWS_TYPE),
                readJson(plan.getRowsData(), ROWS_TYPE),
                plan.getSourceFmeaStudyId(),
                plan.getSourceFmeaRevision(),
                plan.getCreatedBy().getDisplayName(),
                plan.getUpdatedBy().getDisplayName(),
                plan.getCreatedAt(),
                plan.getUpdatedAt());
    }

    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contenu du plan invalide", exception);
        }
    }

    private <T> T readJson(String value, TypeReference<T> type) {
        try {
            return objectMapper.readValue(value, type);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Impossible de lire le contenu enregistré du plan", exception);
        }
    }

    private String valueOrEmpty(String value) {
        return value == null ? "" : value;
    }
}
