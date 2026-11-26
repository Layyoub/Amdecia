package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.UserRole;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class FmeaStudyService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public FmeaStudyService(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public StudyView create(AppUser actor, StudyRequest request) {
        if (actor.getTenant() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Aucune organisation active.");
        }
        String title = required(request.title(), "Le sujet de l'AMDEC est obligatoire.");
        String processItem = required(request.processItem(), "L'élément de processus est obligatoire.");
        String type = request.studyType() == null ? "PROCESS" : request.studyType().trim().toUpperCase();
        if (!List.of("PROCESS", "PRODUCT", "MACHINE").contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le type doit être PROCESS, PRODUCT ou MACHINE.");
        }
        List<RiskInput> rows = request.rows() == null ? List.of() : request.rows();
        if (rows.size() > 500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une étude ne peut dépasser 500 lignes.");

        UUID studyId = UUID.randomUUID();
        Instant now = Instant.now();
        String snapshot = json(request.sourceSnapshot() == null ? Map.of() : request.sourceSnapshot());
        jdbc.update("""
                INSERT INTO fmea_study (id, tenant_id, article_id, synoptique_id, title, study_type,
                    process_item, source_snapshot, status, current_step, revision, revision_date,
                    created_by, updated_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 1, '00', CURRENT_DATE, ?, ?, ?, ?)
                """,
                studyId, actor.getTenant().getId(), request.articleId(), request.synoptiqueId(),
                title, type, processItem, snapshot, actor.getId(), actor.getId(), now, now);

        Map<String, UUID> phases = new HashMap<>();
        Map<String, UUID> operations = new HashMap<>();
        Map<String, UUID> workElements = new HashMap<>();
        Map<String, UUID> failureModes = new HashMap<>();
        Map<String, UUID> causes = new HashMap<>();
        Map<String, UUID> effects = new HashMap<>();
        int order = 0;
        for (RiskInput row : rows) {
            order++;
            saveRisk(studyId, row, order, phases, operations, workElements, failureModes, causes, effects);
        }
        return getStudy(studyId, actor);
    }

    @Transactional
    public RiskView addRisk(UUID studyId, AppUser actor, RiskInput row) {
        requireVisible(studyId, actor);
        Map<String, UUID> phases = new HashMap<>();
        Map<String, UUID> operations = new HashMap<>();
        Map<String, UUID> workElements = new HashMap<>();
        Map<String, UUID> failureModes = new HashMap<>();
        Map<String, UUID> causes = new HashMap<>();
        Map<String, UUID> effects = new HashMap<>();
        loadExistingMappings(studyId, phases, operations, workElements, failureModes, causes, effects);
        int order = jdbc.queryForObject("""
                SELECT COUNT(*) FROM fmea_risk r
                JOIN fmea_cause c ON c.id=r.cause_id
                JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id WHERE p.study_id=?
                """, Integer.class, studyId) + 1;
        UUID riskId = saveRisk(studyId, row, order, phases, operations, workElements, failureModes, causes, effects);
        return rows(studyId, actor).stream().filter(risk -> risk.id().equals(riskId)).findFirst()
                .orElseThrow(() -> new IllegalStateException("La ligne AMDEC créée n'est pas disponible."));
    }

    @Transactional(readOnly = true)
    public List<StudySummary> list(AppUser actor) {
        if (actor.getRoles().contains(UserRole.SUPERADMIN)) {
            return jdbc.query("""
                SELECT s.id, s.title, s.process_item, s.study_type, s.status, s.current_step,
                       s.revision, s.updated_at, COUNT(r.id) AS risk_count
                FROM fmea_study s
                LEFT JOIN fmea_phase p ON p.study_id=s.id
                LEFT JOIN fmea_operation o ON o.phase_id=p.id
                LEFT JOIN fmea_work_element w ON w.operation_id=o.id
                LEFT JOIN fmea_failure_mode f ON f.work_element_id=w.id
                LEFT JOIN fmea_risk r ON r.cause_id IN (SELECT c.id FROM fmea_cause c WHERE c.failure_mode_id=f.id)
                GROUP BY s.id, s.title, s.process_item, s.study_type, s.status, s.current_step, s.revision, s.updated_at
                ORDER BY s.updated_at DESC
                """, this::mapSummary);
        }
        if (actor.getTenant() == null) return List.of();
        return jdbc.query("""
                SELECT s.id, s.title, s.process_item, s.study_type, s.status, s.current_step,
                       s.revision, s.updated_at, COUNT(r.id) AS risk_count
                FROM fmea_study s
                LEFT JOIN fmea_phase p ON p.study_id=s.id
                LEFT JOIN fmea_operation o ON o.phase_id=p.id
                LEFT JOIN fmea_work_element w ON w.operation_id=o.id
                LEFT JOIN fmea_failure_mode f ON f.work_element_id=w.id
                LEFT JOIN fmea_risk r ON r.cause_id IN (SELECT c.id FROM fmea_cause c WHERE c.failure_mode_id=f.id)
                WHERE s.tenant_id=?
                GROUP BY s.id, s.title, s.process_item, s.study_type, s.status, s.current_step, s.revision, s.updated_at
                ORDER BY s.updated_at DESC
                """, this::mapSummary, actor.getTenant().getId());
    }

    @Transactional(readOnly = true)
    public StudyView getStudy(UUID id, AppUser actor) {
        String query = actor.getRoles().contains(UserRole.SUPERADMIN)
                ? """
                  SELECT id, title, process_item, study_type, status, current_step, revision, updated_at,
                         0 AS risk_count
                  FROM fmea_study WHERE id=?
                  """
                : """
                  SELECT id, title, process_item, study_type, status, current_step, revision, updated_at,
                         0 AS risk_count
                  FROM fmea_study WHERE id=? AND tenant_id=?
                  """;
        List<Object> parameters = new ArrayList<>();
        parameters.add(id);
        if (!actor.getRoles().contains(UserRole.SUPERADMIN)) {
            if (actor.getTenant() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable.");
            parameters.add(actor.getTenant().getId());
        }
        StudySummary summary = jdbc.query(query, this::mapSummary, parameters.toArray())
                .stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable."));
        String sourceSnapshot = jdbc.queryForObject("SELECT source_snapshot FROM fmea_study WHERE id=?",
                String.class, id);
        return new StudyView(summary, rows(id, actor), parseJson(sourceSnapshot));
    }

    @Transactional
    public StepResult completeStep(UUID studyId, int step, AppUser actor) {
        StudySummary study = getStudy(studyId, actor).study();
        if (step < 1 || step > 7) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "L'étape doit être comprise entre 1 et 7.");
        if (study.currentStep() != step) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "L'étape " + step + " est verrouillée. Terminez d'abord l'étape " + study.currentStep() + ".");
        }
        List<ValidationIssue> issues = validateStep(studyId, step);
        if (!issues.isEmpty()) return new StepResult(step, study.currentStep(), false, issues);

        int nextStep = step == 7 ? 7 : step + 1;
        String status = step == 7 ? "RESULTS_DOCUMENTED" : "IN_PROGRESS";
        jdbc.update("UPDATE fmea_study SET current_step=?, status=?, updated_by=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
                nextStep, status, actor.getId(), studyId);
        return new StepResult(step, nextStep, step == 7, List.of());
    }

    private List<ValidationIssue> validateStep(UUID studyId, int step) {
        List<ValidationIssue> issues = new ArrayList<>();
        if (step == 1) return issues;
        if (step == 2) {
            Integer count = jdbc.queryForObject("""
                    SELECT COUNT(*) FROM fmea_work_element w
                    JOIN fmea_operation o ON o.id=w.operation_id
                    JOIN fmea_phase p ON p.id=o.phase_id WHERE p.study_id=?
                    """, Integer.class, studyId);
            if (count == null || count == 0) issues.add(new ValidationIssue(null, "structure", "Ajoutez au moins une opération et un élément 5M."));
            return issues;
        }
        if (step == 3) {
            addIssues(issues, studyId, """
                    SELECT o.id, o.operation_code FROM fmea_operation o
                    JOIN fmea_phase p ON p.id=o.phase_id
                    WHERE p.study_id=? AND (TRIM(o.function_text)='' OR TRIM(o.requirement_text)='')
                    """, "function_text", "Renseignez la fonction et l'exigence de l'opération.");
            return issues;
        }
        if (step == 4) {
            addIssues(issues, studyId, """
                    SELECT r.id, o.operation_code FROM fmea_risk r
                    JOIN fmea_cause c ON c.id=r.cause_id
                    JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                    JOIN fmea_work_element w ON w.id=f.work_element_id
                    JOIN fmea_operation o ON o.id=w.operation_id
                    JOIN fmea_phase p ON p.id=o.phase_id
                    JOIN fmea_effect e ON e.id=r.effect_id
                    WHERE p.study_id=? AND TRIM(e.description)=''
                    """, "effect", "Décrivez séparément l'effet de défaillance.");
            return issues;
        }
        if (step == 5) {
            addIssues(issues, studyId, """
                    SELECT r.id, o.operation_code FROM fmea_risk r
                    JOIN fmea_cause c ON c.id=r.cause_id
                    JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                    JOIN fmea_work_element w ON w.id=f.work_element_id
                    JOIN fmea_operation o ON o.id=w.operation_id
                    JOIN fmea_phase p ON p.id=o.phase_id
                    WHERE p.study_id=? AND (r.severity IS NULL OR r.occurrence IS NULL OR r.detection IS NULL
                       OR r.ap IS NULL OR TRIM(c.prevention_control)='' OR TRIM(r.detection_control)='')
                    """, "S/O/D", "Complétez S, O, D, l'AP calculée et les contrôles de prévention/détection.");
            return issues;
        }
        if (step == 6) {
            addIssues(issues, studyId, """
                    SELECT r.id, o.operation_code FROM fmea_risk r
                    JOIN fmea_cause c ON c.id=r.cause_id
                    JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                    JOIN fmea_work_element w ON w.id=f.work_element_id
                    JOIN fmea_operation o ON o.id=w.operation_id
                    JOIN fmea_phase p ON p.id=o.phase_id
                    WHERE p.study_id=? AND r.ap IN ('H','M')
                      AND NOT EXISTS (SELECT 1 FROM fmea_action a WHERE a.risk_id=r.id AND a.status<>'ANNULEE')
                      AND NOT EXISTS (SELECT 1 FROM fmea_justification j WHERE j.risk_id=r.id AND j.approved_at IS NOT NULL)
                    """, "action", "Ajoutez une action ou documentez l'acceptabilité des contrôles.");
            return issues;
        }
        addIssues(issues, studyId, """
                SELECT r.id, o.operation_code FROM fmea_risk r
                JOIN fmea_cause c ON c.id=r.cause_id
                JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id
                WHERE p.study_id=? AND r.ap='H'
                  AND NOT EXISTS (SELECT 1 FROM fmea_action a WHERE a.risk_id=r.id AND a.status='VERIFIEE_EFFICACE')
                  AND NOT EXISTS (SELECT 1 FROM fmea_justification j WHERE j.risk_id=r.id AND j.approved_at IS NOT NULL)
                """, "result", "Une action H doit être vérifiée efficace ou faire l'objet d'une justification approuvée.");
        return issues;
    }

    private void addIssues(List<ValidationIssue> issues, UUID studyId, String query, String field, String message) {
        issues.addAll(jdbc.query(query, (rs, rowNum) -> new ValidationIssue(
                rs.getObject("id", UUID.class), field, message + " (opération " + rs.getString("operation_code") + ")."), studyId));
    }

    @Transactional(readOnly = true)
    public List<RiskView> rows(UUID studyId, AppUser actor) {
        requireVisible(studyId, actor);
        return jdbc.query("""
                SELECT r.id, p.name AS phase, o.operation_code, o.designation AS operation,
                       w.category AS work_element_type, w.designation AS work_element,
                       o.function_text, e.effect_level, e.description AS effect,
                       f.description AS failure_mode, c.description AS cause,
                       c.prevention_control, r.detection_control, r.detection_control_type,
                       r.severity, r.occurrence, r.detection, r.ap, r.ap_table_version,
                       r.special_characteristic, r.product_specification, r.process_specification,
                       r.review_status, r.residual_severity, r.residual_occurrence, r.residual_detection,
                       r.residual_ap, r.revaluation_verified_at
                FROM fmea_risk r
                JOIN fmea_cause c ON c.id=r.cause_id
                JOIN fmea_effect e ON e.id=r.effect_id
                JOIN fmea_failure_mode f ON f.id=c.failure_mode_id AND f.id=e.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id
                WHERE p.study_id=?
                ORDER BY p.display_order, o.display_order, w.display_order, r.created_at
                """, this::mapRisk, studyId);
    }

    private UUID saveRisk(UUID studyId, RiskInput row, int order,
                          Map<String, UUID> phases, Map<String, UUID> operations,
                          Map<String, UUID> workElements, Map<String, UUID> failureModes,
                          Map<String, UUID> causes, Map<String, UUID> effects) {
        String phase = required(row.phase(), "L'étape de processus est obligatoire (ligne " + order + ").");
        String operationCode = required(row.operationCode(), "Le code opération est obligatoire (ligne " + order + ").");
        String operation = required(row.operation(), "La désignation de l'opération est obligatoire (ligne " + order + ").");
        String workType = required(row.workElementType(), "Le type 5M est obligatoire (ligne " + order + ").").toUpperCase();
        if (!List.of("MANPOWER", "MACHINE", "MATERIAL", "METHOD", "ENVIRONMENT").contains(workType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Type 5M invalide à la ligne " + order + ".");
        }
        String workName = required(row.workElement(), "L'élément 5M est obligatoire (ligne " + order + ").");
        String function = value(row.function());
        String requirement = value(row.requirement());
        String mode = required(row.failureMode(), "Le mode de défaillance est obligatoire (ligne " + order + ").");
        String effectLevel = row.effectLevel() == null ? "PLANT" : row.effectLevel().toUpperCase();
        if (!List.of("PLANT", "NEXT_PLANT", "END_USER").contains(effectLevel)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Niveau d'effet invalide à la ligne " + order + ".");
        }
        String effect = value(row.effect());
        String cause = required(row.cause(), "La cause de défaillance est obligatoire (ligne " + order + ").");
        String prevention = value(row.preventionControl());
        String detection = value(row.detectionControl());
        String detectionType = value(row.detectionControlType());

        UUID phaseId = phases.computeIfAbsent(phase, key -> {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO fmea_phase (id, study_id, name, display_order) VALUES (?, ?, ?, ?)",
                    id, studyId, key, phases.size());
            return id;
        });
        String operationKey = phase + "\u0000" + operationCode + "\u0000" + operation;
        UUID operationId = operations.computeIfAbsent(operationKey, key -> {
            UUID id = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO fmea_operation (id, phase_id, operation_code, designation, process_item,
                        function_text, requirement_text, display_order)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """, id, phaseId, operationCode, operation, value(row.processItem()), function, requirement, operations.size());
            return id;
        });
        String workKey = operationKey + "\u0000" + workType + "\u0000" + workName;
        UUID workId = workElements.computeIfAbsent(workKey, key -> {
            UUID id = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO fmea_work_element (id, operation_id, category, designation, function_text, display_order)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, id, operationId, workType, workName, value(row.workElementFunction()), workElements.size());
            return id;
        });
        String modeKey = workKey + "\u0000" + mode;
        UUID modeId = failureModes.computeIfAbsent(modeKey, key -> {
            UUID id = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO fmea_failure_mode (id, work_element_id, description, created_at, updated_at)
                    VALUES (?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                    """, id, workId, mode);
            return id;
        });
        String causeKey = modeKey + "\u0000" + cause + "\u0000" + prevention;
        UUID causeId = causes.computeIfAbsent(causeKey, key -> {
            UUID id = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO fmea_cause (id, failure_mode_id, description, prevention_control, occurrence, created_at)
                    VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                    """, id, modeId, cause, prevention, row.occurrence());
            return id;
        });
        String effectKey = modeKey + "\u0000" + effectLevel + "\u0000" + effect;
        UUID effectId = effects.computeIfAbsent(effectKey, key -> {
            UUID id = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO fmea_effect (id, failure_mode_id, effect_level, description, severity, created_at)
                    VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                    """, id, modeId, effectLevel, effect, row.severity());
            return id;
        });

        Integer duplicate = jdbc.queryForObject("SELECT COUNT(*) FROM fmea_risk WHERE cause_id=? AND effect_id=?",
                Integer.class, causeId, effectId);
        if (duplicate != null && duplicate > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette combinaison cause/effet existe déjà dans l'étude.");
        }
        UUID riskId = UUID.randomUUID();
        String ap = row.ap() == null || row.ap().isBlank() ? null : row.ap().toUpperCase();
        jdbc.update("""
                INSERT INTO fmea_risk (id, cause_id, effect_id, detection_control, detection_control_type,
                    severity, occurrence, detection, ap, ap_table_version, special_characteristic,
                    product_specification, process_specification, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """, riskId, causeId, effectId, detection, detectionType, row.severity(), row.occurrence(),
                row.detection(), ap, row.apTableVersion(), valueOr(row.specialCharacteristic(), "NA"),
                value(row.productSpecification()), value(row.processSpecification()));
        return riskId;
    }

    private void loadExistingMappings(UUID studyId, Map<String, UUID> phases, Map<String, UUID> operations,
                                      Map<String, UUID> workElements, Map<String, UUID> failureModes,
                                      Map<String, UUID> causes, Map<String, UUID> effects) {
        jdbc.query("SELECT id, name FROM fmea_phase WHERE study_id=?", (rs, rowNum) -> {
            phases.put(rs.getString("name"), rs.getObject("id", UUID.class));
            return null;
        }, studyId);
        jdbc.query("""
                SELECT p.name AS phase, o.operation_code, o.designation, o.id
                FROM fmea_operation o JOIN fmea_phase p ON p.id=o.phase_id WHERE p.study_id=?
                """, (rs, rowNum) -> {
            operations.put(rs.getString("phase") + "\u0000" + rs.getString("operation_code") + "\u0000"
                    + rs.getString("designation"), rs.getObject("id", UUID.class));
            return null;
        }, studyId);
        jdbc.query("""
                SELECT p.name AS phase, o.operation_code, o.designation AS operation,
                       w.category, w.designation AS work_element, w.id
                FROM fmea_work_element w JOIN fmea_operation o ON o.id=w.operation_id
                JOIN fmea_phase p ON p.id=o.phase_id WHERE p.study_id=?
                """, (rs, rowNum) -> {
            String operationKey = rs.getString("phase") + "\u0000" + rs.getString("operation_code") + "\u0000" + rs.getString("operation");
            workElements.put(operationKey + "\u0000" + rs.getString("category") + "\u0000"
                    + rs.getString("work_element"), rs.getObject("id", UUID.class));
            return null;
        }, studyId);
        jdbc.query("""
                SELECT p.name AS phase, o.operation_code, o.designation AS operation,
                       w.category, w.designation AS work_element, f.description AS failure_mode, f.id
                FROM fmea_failure_mode f JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id JOIN fmea_phase p ON p.id=o.phase_id
                WHERE p.study_id=?
                """, (rs, rowNum) -> {
            String workKey = rs.getString("phase") + "\u0000" + rs.getString("operation_code") + "\u0000"
                    + rs.getString("operation") + "\u0000" + rs.getString("category") + "\u0000" + rs.getString("work_element");
            failureModes.put(workKey + "\u0000" + rs.getString("failure_mode"), rs.getObject("id", UUID.class));
            return null;
        }, studyId);
        jdbc.query("""
                SELECT p.name AS phase, o.operation_code, o.designation AS operation,
                       w.category, w.designation AS work_element, f.description AS failure_mode,
                       c.description AS cause, c.prevention_control, c.id
                FROM fmea_cause c JOIN fmea_failure_mode f ON f.id=c.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id JOIN fmea_phase p ON p.id=o.phase_id
                WHERE p.study_id=?
                """, (rs, rowNum) -> {
            String modeKey = rs.getString("phase") + "\u0000" + rs.getString("operation_code") + "\u0000"
                    + rs.getString("operation") + "\u0000" + rs.getString("category") + "\u0000"
                    + rs.getString("work_element") + "\u0000" + rs.getString("failure_mode");
            causes.put(modeKey + "\u0000" + rs.getString("cause") + "\u0000"
                    + rs.getString("prevention_control"), rs.getObject("id", UUID.class));
            return null;
        }, studyId);
        jdbc.query("""
                SELECT p.name AS phase, o.operation_code, o.designation AS operation,
                       w.category, w.designation AS work_element, f.description AS failure_mode,
                       e.effect_level, e.description AS effect, e.id
                FROM fmea_effect e JOIN fmea_failure_mode f ON f.id=e.failure_mode_id
                JOIN fmea_work_element w ON w.id=f.work_element_id
                JOIN fmea_operation o ON o.id=w.operation_id JOIN fmea_phase p ON p.id=o.phase_id
                WHERE p.study_id=?
                """, (rs, rowNum) -> {
            String modeKey = rs.getString("phase") + "\u0000" + rs.getString("operation_code") + "\u0000"
                    + rs.getString("operation") + "\u0000" + rs.getString("category") + "\u0000"
                    + rs.getString("work_element") + "\u0000" + rs.getString("failure_mode");
            effects.put(modeKey + "\u0000" + rs.getString("effect_level") + "\u0000"
                    + rs.getString("effect"), rs.getObject("id", UUID.class));
            return null;
        }, studyId);
    }

    private void requireVisible(UUID id, AppUser actor) {
        if (actor.getRoles().contains(UserRole.SUPERADMIN)) {
            Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM fmea_study WHERE id=?", Integer.class, id);
            if (count == null || count != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable.");
            return;
        }
        if (actor.getTenant() == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable.");
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM fmea_study WHERE id=? AND tenant_id=?",
                Integer.class, id, actor.getTenant().getId());
        if (count == null || count != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Étude AMDEC introuvable.");
    }

    private RiskView mapRisk(ResultSet rs, int rowNum) throws SQLException {
        return new RiskView(
                rs.getObject("id", UUID.class), rs.getString("phase"), rs.getString("operation_code"),
                rs.getString("operation"), rs.getString("work_element_type"), rs.getString("work_element"),
                rs.getString("function_text"), rs.getString("effect_level"), rs.getString("effect"),
                rs.getString("failure_mode"), rs.getString("cause"), rs.getString("prevention_control"),
                rs.getString("detection_control"), rs.getString("detection_control_type"),
                (Integer) rs.getObject("severity"), (Integer) rs.getObject("occurrence"), (Integer) rs.getObject("detection"),
                rs.getString("ap"), rs.getString("ap_table_version"), rs.getString("special_characteristic"),
                rs.getString("product_specification"), rs.getString("process_specification"),
                rs.getString("review_status"), (Integer) rs.getObject("residual_severity"),
                (Integer) rs.getObject("residual_occurrence"), (Integer) rs.getObject("residual_detection"),
                rs.getString("residual_ap"), rs.getTimestamp("revaluation_verified_at") == null
                        ? null : rs.getTimestamp("revaluation_verified_at").toInstant());
    }

    private StudySummary mapSummary(ResultSet rs, int rowNum) throws SQLException {
        return new StudySummary(
                rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("process_item"),
                rs.getString("study_type"), rs.getString("status"), rs.getInt("current_step"),
                rs.getString("revision"), rs.getTimestamp("updated_at").toInstant(), rs.getInt("risk_count"));
    }

    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Données source invalides.", exception);
        }
    }

    private Object parseJson(String value) {
        try {
            return objectMapper.readValue(value, Object.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("L'instantané source de l'étude est invalide.", exception);
        }
    }

    private static String required(String value, String message) {
        if (value == null || value.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        return value.trim();
    }

    private static String value(String value) { return value == null ? "" : value.trim(); }
    private static String valueOr(String value, String fallback) { return value == null || value.isBlank() ? fallback : value.trim(); }

    public record StudyRequest(
            String title,
            String processItem,
            String studyType,
            UUID articleId,
            UUID synoptiqueId,
            Object sourceSnapshot,
            List<RiskInput> rows) {
    }

    public record RiskInput(
            String phase,
            String operationCode,
            String operation,
            String processItem,
            String function,
            String requirement,
            String workElementType,
            String workElement,
            String workElementFunction,
            String effectLevel,
            String effect,
            Integer severity,
            String failureMode,
            String cause,
            Integer occurrence,
            String preventionControl,
            String detectionControl,
            String detectionControlType,
            Integer detection,
            String ap,
            String apTableVersion,
            String specialCharacteristic,
            String productSpecification,
            String processSpecification) {
    }

    public record StudySummary(UUID id, String title, String processItem, String studyType, String status,
                               int currentStep, String revision, Instant updatedAt, int riskCount) {
    }

    public record StudyView(StudySummary study, List<RiskView> rows, Object sourceSnapshot) {
    }

    public record ValidationIssue(UUID rowId, String field, String message) {
    }

    public record StepResult(int completedStep, int currentStep, boolean studyCompleted, List<ValidationIssue> issues) {
    }

    public record RiskView(
            UUID id, String phase, String operationCode, String operation, String workElementType,
            String workElement, String function, String effectLevel, String effect, String failureMode,
            String cause, String preventionControl, String detectionControl, String detectionControlType,
            Integer severity, Integer occurrence, Integer detection, String ap, String apTableVersion,
            String specialCharacteristic, String productSpecification, String processSpecification,
            String reviewStatus, Integer residualSeverity, Integer residualOccurrence,
            Integer residualDetection, String residualAp, Instant revaluationVerifiedAt) {
    }
}
