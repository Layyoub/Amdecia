package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.UserRole;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class FmeaRiskService {
    private static final Set<String> TERMINAL_ACTIONS = Set.of("VERIFIEE_EFFICACE", "ANNULEE");
    private static final Map<String, Set<String>> TRANSITIONS = Map.of(
            "A_DEFINIR", Set.of("PLANIFIEE", "ANNULATION_PROPOSEE", "ANNULEE"),
            "PLANIFIEE", Set.of("EN_COURS", "ANNULATION_PROPOSEE", "ANNULEE"),
            "EN_COURS", Set.of("REALISEE", "ANNULATION_PROPOSEE", "ANNULEE"),
            "REALISEE", Set.of("VERIFIEE_EFFICACE", "INEFFICACE"),
            "INEFFICACE", Set.of("PLANIFIEE", "EN_COURS", "ANNULEE"),
            "ANNULATION_PROPOSEE", Set.of("A_DEFINIR", "ANNULEE")
    );

    private final JdbcTemplate jdbc;
    private final ApRuleService apRules;
    private final AuditService audit;
    private final ObjectMapper objectMapper;

    public FmeaRiskService(JdbcTemplate jdbc, ApRuleService apRules, AuditService audit, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.apRules = apRules;
        this.audit = audit;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public RatingResult rate(UUID riskId, AppUser actor, RatingRequest request, HttpServletRequest servletRequest) {
        RiskContext risk = findRisk(riskId, actor);
        ApRuleService.Calculation calculation = apRules.calculate(
                request.tableVersion(), request.severity(), request.occurrence(), request.detection());
        boolean hasInitialRating = risk.ap() != null;
        if (hasInitialRating && risk.severity() != null && request.severity() < risk.severity()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "La gravité initiale ne peut pas diminuer. Une diminution ne peut être évaluée qu'après une modification réelle de l'effet.");
        }
        boolean occurrenceImproved = hasInitialRating && risk.occurrence() != null && request.occurrence() < risk.occurrence();
        boolean detectionImproved = hasInitialRating && risk.detection() != null && request.detection() < risk.detection();
        if (occurrenceImproved || detectionImproved) {
            Integer effectiveActions = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM fmea_action
                    WHERE risk_id=? AND status='VERIFIEE_EFFICACE'
                    """, Integer.class, riskId);
            if (effectiveActions == null || effectiveActions == 0) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "L'occurrence ou la détection ne peut être améliorée qu'après vérification d'une action efficace.");
            }
        }
        jdbc.update("""
                UPDATE fmea_risk SET severity=?, occurrence=?, detection=?, ap=?, ap_table_version=?, updated_at=?
                WHERE id=?
                """, request.severity(), request.occurrence(), request.detection(), calculation.ap(),
                calculation.tableVersion(), Timestamp.from(Instant.now()), riskId);
        recordChange(risk, actor, "INITIAL_RATING", request, calculation.ap());
        ActionView action = reconcileAutomaticAction(risk, actor, calculation.ap());
        audit.record(actor.getTenant(), actor, "UPDATE", "FMEA_RISK", riskId.toString(),
                "Cotations initiales S/O/D enregistrées; AP " + calculation.ap(), servletRequest);
        return new RatingResult(riskId, request.severity(), request.occurrence(), request.detection(),
                calculation.ap(), calculation.tableVersion(), calculation.verificationStatus(), action);
    }

    @Transactional
    public RatingResult reevaluate(UUID riskId, AppUser actor, RevaluationRequest request, HttpServletRequest servletRequest) {
        RiskContext risk = findRisk(riskId, actor);
        if (risk.severity() == null || risk.occurrence() == null || risk.detection() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Les cotations initiales doivent être complétées avant la réévaluation.");
        }
        Integer effectiveActions = jdbc.queryForObject("""
                SELECT COUNT(*) FROM fmea_action
                WHERE risk_id=? AND status='VERIFIEE_EFFICACE'
                """, Integer.class, riskId);
        if (effectiveActions == null || effectiveActions == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Une action doit être vérifiée efficace avant toute réévaluation.");
        }
        if (request.severity() < risk.severity()
                && (!request.severityEffectRemoved() || request.effectRemovalEvidence() == null
                || request.effectRemovalEvidence().isBlank())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "La gravité ne peut diminuer que si l'effet a réellement été supprimé, avec justification.");
        }
        ApRuleService.Calculation calculation = apRules.calculate(
                request.tableVersion(), request.severity(), request.occurrence(), request.detection());
        jdbc.update("""
                UPDATE fmea_risk SET residual_severity=?, residual_occurrence=?, residual_detection=?,
                    residual_ap=?, revaluation_verified_at=?, updated_at=? WHERE id=?
                """, request.severity(), request.occurrence(), request.detection(), calculation.ap(),
                Timestamp.from(Instant.now()), Timestamp.from(Instant.now()), riskId);
        recordChange(risk, actor, "RESIDUAL_RATING", request, calculation.ap());
        ActionView followUp = reconcileAutomaticAction(risk, actor, calculation.ap());
        audit.record(actor.getTenant(), actor, "UPDATE", "FMEA_RISK", riskId.toString(),
                "Réévaluation S/O/D enregistrée; AP " + calculation.ap(), servletRequest);
        return new RatingResult(riskId, request.severity(), request.occurrence(), request.detection(),
                calculation.ap(), calculation.tableVersion(), calculation.verificationStatus(), followUp);
    }

    @Transactional(readOnly = true)
    public List<ActionView> actions(UUID studyId, AppUser actor) {
        ensureStudyVisible(studyId, actor);
        return jdbc.query("""
                SELECT a.id, a.risk_id, a.action_type, a.description, a.responsible_name, a.due_date,
                       a.status, a.priority, a.mandatory, a.auto_generated, a.effectiveness_evidence
                FROM fmea_action a
                JOIN fmea_risk r ON r.id=a.risk_id
                JOIN fmea_cause c ON c.id=r.cause_id
                JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id
                WHERE p.study_id=?
                ORDER BY CASE a.priority WHEN 'H' THEN 0 WHEN 'M' THEN 1 ELSE 2 END, a.created_at
                """, this::mapAction, studyId);
    }

    @Transactional(readOnly = true)
    public List<ActionBoardView> boardActions(AppUser actor) {
        return queryBoardActions(actor, false);
    }

    @Transactional(readOnly = true)
    public List<ActionBoardView> reviewActions(AppUser actor) {
        requireReviewer(actor);
        return queryBoardActions(actor, true);
    }

    @Transactional
    public ActionView addManualAction(UUID riskId, AppUser actor, ManualActionRequest request,
                                      HttpServletRequest servletRequest) {
        RiskContext risk = findRisk(riskId, actor);
        String type = required(request.type(), "Le type d'action est obligatoire.").toUpperCase();
        if (!Set.of("PREVENTION", "DETECTION").contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le type d'action doit être PREVENTION ou DETECTION.");
        }
        String priority = risk.ap() == null ? "L" : risk.ap();
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO fmea_action (id, risk_id, action_type, description, responsible_id,
                    responsible_name, due_date, status, priority, mandatory, auto_generated,
                    open_action_key, effectiveness_evidence, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'A_DEFINIR', ?, FALSE, FALSE, NULL, '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """, id, riskId, type, required(request.description(), "La description de l'action est obligatoire."),
                request.responsibleId(), value(request.responsibleName()), request.dueDate(), priority);
        insertHistory(id, actor, null, "A_DEFINIR", "Action manuelle créée.");
        audit.record(actor.getTenant(), actor, "CREATE", "FMEA_ACTION", id.toString(),
                "Action manuelle pour le risque " + riskId, servletRequest);
        return findAction(id);
    }

    @Transactional
    public ActionView transitionAction(UUID actionId, AppUser actor, TransitionRequest request,
                                       HttpServletRequest servletRequest) {
        ActionState current = jdbc.query("""
                SELECT id, risk_id, status FROM fmea_action WHERE id=?
                """, (rs, rowNum) -> new ActionState(
                rs.getObject("id", UUID.class), rs.getObject("risk_id", UUID.class), rs.getString("status")),
                actionId)
                .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Action introuvable."));
        findRisk(current.riskId(), actor);
        String next = required(request.status(), "Le statut cible est obligatoire.").toUpperCase();
        if (!TRANSITIONS.getOrDefault(current.status(), Set.of()).contains(next)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Transition d'action interdite : " + current.status() + " → " + next + ".");
        }
        if ("REALISEE".equals(current.status())
                && Set.of("VERIFIEE_EFFICACE", "INEFFICACE").contains(next)) {
            requireReviewer(actor);
        }
        String proof = value(request.evidence());
        if (Set.of("REALISEE", "VERIFIEE_EFFICACE").contains(next) && proof.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Une preuve est obligatoire pour déclarer l'action réalisée et vérifier son efficacité.");
        }
        if ("INEFFICACE".equals(next) && value(request.note()).isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le motif du refus d'efficacité est obligatoire.");
        }
        String openKey = TERMINAL_ACTIONS.contains(next) ? null : "OPEN";
        jdbc.update("""
                UPDATE fmea_action SET status=?, effectiveness_evidence=?, open_action_key=?, updated_at=CURRENT_TIMESTAMP
                WHERE id=?
                """, next, proof, openKey, actionId);
        insertHistory(actionId, actor, current.status(), next, value(request.note()));
        if ("VERIFIEE_EFFICACE".equals(next)) {
            jdbc.update("UPDATE fmea_risk SET revaluation_verified_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?",
                    current.riskId());
        }
        audit.record(actor.getTenant(), actor, "UPDATE", "FMEA_ACTION", actionId.toString(),
                current.status() + " → " + next, servletRequest);
        return findAction(actionId);
    }

    private ActionView reconcileAutomaticAction(RiskContext risk, AppUser actor, String priority) {
        List<ActionView> open = jdbc.query("""
                SELECT id, risk_id, action_type, description, responsible_name, due_date, status,
                       priority, mandatory, auto_generated, effectiveness_evidence
                FROM fmea_action WHERE risk_id=? AND auto_generated=TRUE AND open_action_key='OPEN'
                """, this::mapAction, risk.id());
        if ("L".equals(priority)) {
            if (!open.isEmpty()) {
                ActionView action = open.getFirst();
                if (!"ANNULATION_PROPOSEE".equals(action.status())) {
                    jdbc.update("""
                            UPDATE fmea_action SET status='ANNULATION_PROPOSEE', priority='L',
                                mandatory=FALSE, updated_at=CURRENT_TIMESTAMP WHERE id=?
                            """, action.id());
                    insertHistory(action.id(), actor, action.status(), "ANNULATION_PROPOSEE",
                            "L'AP est passée à L; annulation proposée sans supprimer l'action.");
                    return findAction(action.id());
                }
                return action;
            }
            return null;
        }
        boolean mandatory = "H".equals(priority);
        if (!open.isEmpty()) {
            ActionView action = open.getFirst();
            String nextStatus = "ANNULATION_PROPOSEE".equals(action.status()) ? "A_DEFINIR" : action.status();
            jdbc.update("""
                    UPDATE fmea_action SET priority=?, mandatory=?, status=?, updated_at=CURRENT_TIMESTAMP
                    WHERE id=?
                    """, priority, mandatory, nextStatus, action.id());
            if (!nextStatus.equals(action.status())) {
                insertHistory(action.id(), actor, action.status(), nextStatus, "L'AP est repassée à " + priority + ".");
            }
            return findAction(action.id());
        }
        String actionType = "PREVENTION";
        String description = "Cause : " + risk.causeDescription()
                + " · Prévention actuelle : " + (risk.preventionControl().isBlank() ? "à définir" : risk.preventionControl())
                + " · Détection actuelle : " + (risk.detectionControl().isBlank() ? "à définir" : risk.detectionControl());
        UUID actionId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO fmea_action (id, risk_id, action_type, description, responsible_name,
                    due_date, status, priority, mandatory, auto_generated, open_action_key,
                    effectiveness_evidence, created_at, updated_at)
                VALUES (?, ?, ?, ?, '', NULL, 'A_DEFINIR', ?, ?, TRUE, 'OPEN', '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """, actionId, risk.id(), actionType, description, priority, mandatory);
        insertHistory(actionId, actor, null, "A_DEFINIR", "Action automatique créée pour l'AP " + priority + ".");
        return findAction(actionId);
    }

    private RiskContext findRisk(UUID riskId, AppUser actor) {
        String query = """
                SELECT r.id, r.severity, r.occurrence, r.detection, r.ap, c.description AS cause,
                       c.prevention_control, r.detection_control, s.id AS study_id, s.tenant_id
                FROM fmea_risk r
                JOIN fmea_cause c ON c.id=r.cause_id
                JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id
                JOIN fmea_study s ON s.id=p.study_id
                WHERE r.id=?
                """;
        RiskContext risk = jdbc.query(query, (rs, rowNum) -> new RiskContext(
                        rs.getObject("id", UUID.class), nullableInt(rs, "severity"), nullableInt(rs, "occurrence"),
                        nullableInt(rs, "detection"), rs.getString("ap"), rs.getString("cause"),
                        rs.getString("prevention_control"), rs.getString("detection_control"),
                        rs.getObject("study_id", UUID.class), rs.getObject("tenant_id", UUID.class)),
                riskId).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ligne AMDEC introuvable."));
        if (!actor.getRoles().contains(UserRole.SUPERADMIN)
                && (actor.getTenant() == null || !risk.tenantId().equals(actor.getTenant().getId()))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Ligne AMDEC introuvable.");
        }
        return risk;
    }

    private void ensureStudyVisible(UUID studyId, AppUser actor) {
        if (actor.getRoles().contains(UserRole.SUPERADMIN)) return;
        if (actor.getTenant() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable.");
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM fmea_study WHERE id=? AND tenant_id=?",
                Integer.class, studyId, actor.getTenant().getId());
        if (count == null || count != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable.");
    }

    private ActionView findAction(UUID id) {
        return jdbc.query("""
                SELECT id, risk_id, action_type, description, responsible_name, due_date, status,
                       priority, mandatory, auto_generated, effectiveness_evidence
                FROM fmea_action WHERE id=?
                """, this::mapAction, id).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Action introuvable."));
    }

    private List<ActionBoardView> queryBoardActions(AppUser actor, boolean awaitingReview) {
        String query = """
                SELECT a.id, a.risk_id, a.action_type, a.description, a.responsible_name, a.due_date,
                       a.status, a.priority, a.mandatory, a.auto_generated, a.effectiveness_evidence,
                       s.title AS study_title, s.process_item, p.name AS phase_name,
                       o.operation_code, o.designation AS operation, w.category AS work_element_type,
                       w.designation AS work_element, f.description AS failure_mode,
                       c.description AS cause, e.description AS effect
                FROM fmea_action a
                JOIN fmea_risk r ON r.id=a.risk_id
                JOIN fmea_effect e ON e.id=r.effect_id
                JOIN fmea_cause c ON c.id=r.cause_id
                JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id
                JOIN fmea_study s ON s.id=p.study_id
                """;
        if (awaitingReview) query += " WHERE a.status='REALISEE'";
        if (!actor.getRoles().contains(UserRole.SUPERADMIN)) {
            if (actor.getTenant() == null) return List.of();
            query += awaitingReview ? " AND s.tenant_id=?" : " WHERE s.tenant_id=?";
        }
        query += " ORDER BY CASE a.priority WHEN 'H' THEN 0 WHEN 'M' THEN 1 ELSE 2 END, a.due_date NULLS LAST, a.created_at";
        if (actor.getRoles().contains(UserRole.SUPERADMIN) || actor.getTenant() == null) {
            return jdbc.query(query, this::mapBoardAction);
        }
        return jdbc.query(query, this::mapBoardAction, actor.getTenant().getId());
    }

    private ActionBoardView mapBoardAction(ResultSet rs, int rowNum) throws SQLException {
        return new ActionBoardView(
                rs.getObject("id", UUID.class), rs.getObject("risk_id", UUID.class),
                rs.getString("action_type"), rs.getString("description"), rs.getString("responsible_name"),
                rs.getDate("due_date") == null ? null : rs.getDate("due_date").toLocalDate(),
                rs.getString("status"), rs.getString("priority"), rs.getBoolean("mandatory"),
                rs.getBoolean("auto_generated"), rs.getString("effectiveness_evidence"),
                rs.getString("study_title"), rs.getString("process_item"), rs.getString("phase_name"),
                rs.getString("operation_code"), rs.getString("operation"), rs.getString("work_element_type"),
                rs.getString("work_element"), rs.getString("failure_mode"), rs.getString("cause"),
                rs.getString("effect"));
    }

    private static void requireReviewer(AppUser actor) {
        if (!actor.getRoles().contains(UserRole.SUPERADMIN) && !actor.getRoles().contains(UserRole.ADMIN)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Seul un administrateur peut approuver ou refuser l'efficacité d'une action.");
        }
    }

    private ActionView mapAction(ResultSet rs, int rowNum) throws SQLException {
        return new ActionView(rs.getObject("id", UUID.class), rs.getObject("risk_id", UUID.class),
                rs.getString("action_type"), rs.getString("description"), rs.getString("responsible_name"),
                rs.getDate("due_date") == null ? null : rs.getDate("due_date").toLocalDate(),
                rs.getString("status"), rs.getString("priority"), rs.getBoolean("mandatory"),
                rs.getBoolean("auto_generated"), rs.getString("effectiveness_evidence"));
    }

    private void insertHistory(UUID actionId, AppUser actor, String oldStatus, String newStatus, String note) {
        jdbc.update("""
                INSERT INTO fmea_action_history (id, action_id, actor_id, old_status, new_status, note, created_at)
                VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, UUID.randomUUID(), actionId, actor.getId(), oldStatus, newStatus, value(note));
    }

    private void recordChange(RiskContext risk, AppUser actor, String entityType, Object requested, String ap) {
        String json;
        try {
            json = objectMapper.writeValueAsString(Map.of(
                    "before", Map.of("severity", risk.severity() == null ? 0 : risk.severity(),
                            "occurrence", risk.occurrence() == null ? 0 : risk.occurrence(),
                            "detection", risk.detection() == null ? 0 : risk.detection(),
                            "ap", risk.ap() == null ? "" : risk.ap()),
                    "requested", requested,
                    "ap", ap));
        } catch (JsonProcessingException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Impossible d'enregistrer l'historique de cotation.", exception);
        }
        jdbc.update("""
                INSERT INTO fmea_revision_log (id, study_id, revision, entity_type, entity_id, change_data, actor_id, created_at)
                VALUES (?, ?, '00', ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, UUID.randomUUID(), risk.studyId(), entityType, risk.id(), json, actor.getId());
    }

    private static Integer nullableInt(ResultSet rs, String column) throws SQLException {
        Object value = rs.getObject(column);
        return value == null ? null : ((Number) value).intValue();
    }

    private static String required(String value, String message) {
        if (value == null || value.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        return value.trim();
    }

    private static String value(String value) { return value == null ? "" : value.trim(); }

    public record RatingRequest(int severity, int occurrence, int detection, String tableVersion) {
    }

    public record RevaluationRequest(int severity, int occurrence, int detection, String tableVersion,
                                     boolean severityEffectRemoved, String effectRemovalEvidence) {
    }

    public record ManualActionRequest(String type, String description, UUID responsibleId,
                                      String responsibleName, java.time.LocalDate dueDate) {
    }

    public record TransitionRequest(String status, String evidence, String note) {
    }

    public record RatingResult(UUID riskId, int severity, int occurrence, int detection,
                               String ap, String tableVersion, String verificationStatus,
                               ActionView action) {
    }

    public record ActionView(UUID id, UUID riskId, String type, String description, String responsible,
                             java.time.LocalDate dueDate, String status, String priority, boolean mandatory,
                             boolean autoGenerated, String effectivenessEvidence) {
    }

    public record ActionBoardView(UUID id, UUID riskId, String type, String description, String responsible,
                                 java.time.LocalDate dueDate, String status, String priority, boolean mandatory,
                                 boolean autoGenerated, String effectivenessEvidence, String studyTitle,
                                 String processItem, String phase, String operationCode, String operation,
                                 String workElementType, String workElement, String failureMode, String cause,
                                 String effect) {
    }

    private record RiskContext(UUID id, Integer severity, Integer occurrence, Integer detection, String ap,
                               String causeDescription, String preventionControl, String detectionControl,
                               UUID studyId, UUID tenantId) {
    }

    private record ActionState(UUID id, UUID riskId, String status) {
    }
}
