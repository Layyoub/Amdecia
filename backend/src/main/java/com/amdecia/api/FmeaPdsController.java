package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.SurveillancePlan;
import com.amdecia.domain.SurveillancePlanRepository;
import com.amdecia.domain.UserRole;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
public class FmeaPdsController {
    private static final TypeReference<List<Map<String, Object>>> ROWS_TYPE = new TypeReference<>() {};
    private final FmeaStudyService studies;
    private final SurveillancePlanRepository plans;
    private final AuthController auth;
    private final AuditService audit;
    private final ObjectMapper objectMapper;

    public FmeaPdsController(
            FmeaStudyService studies,
            SurveillancePlanRepository plans,
            AuthController auth,
            AuditService audit,
            ObjectMapper objectMapper) {
        this.studies = studies;
        this.plans = plans;
        this.auth = auth;
        this.audit = audit;
        this.objectMapper = objectMapper;
    }

    @PostMapping("/api/v1/fmea/studies/{studyId}/generate-pds")
    @Transactional
    public GenerationResult generate(
            @PathVariable UUID studyId,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        if (actor.getTenant() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Aucune organisation active.");
        }
        FmeaStudyService.StudyView study = studies.getStudy(studyId, actor);
        SurveillancePlan plan = plans.findBySourceFmeaStudyId(studyId).orElse(null);
        boolean created = plan == null;
        List<Map<String, Object>> rows = created ? new ArrayList<>() : readRows(plan.getRowsData());
        Set<String> existing = new HashSet<>();
        int nextCharacteristic = 1001;
        for (Map<String, Object> row : rows) {
            String sourceRowId = text(row.get("sourceAmdecRowId"));
            String sourceControl = text(row.get("sourceControlType"));
            if (!sourceRowId.isBlank() && !sourceControl.isBlank()) existing.add(sourceRowId + ":" + sourceControl);
            String number = text(row.get("characteristicNo"));
            if (number.matches("F\\d+")) {
                nextCharacteristic = Math.max(nextCharacteristic, Integer.parseInt(number.substring(1)) + 1);
            }
        }

        int added = 0;
        for (FmeaStudyService.RiskView risk : study.rows()) {
            for (String controlType : List.of("PREVENTION", "DETECTION")) {
                String key = risk.id() + ":" + controlType;
                if (existing.contains(key)) continue;
                rows.add(toPdsRow(risk, study.study(), controlType, "F" + nextCharacteristic++));
                added++;
            }
        }
        LocalDate today = LocalDate.now();
        if (created) {
            Map<String, Object> source = sourceMap(study.sourceSnapshot());
            String articleReference = value(source.get("reference"), study.study().processItem());
            String articleDesignation = value(source.get("designation"), study.study().processItem());
            Map<String, Object> cover = new LinkedHashMap<>();
            cover.put("sourceReference", articleReference);
            cover.put("sourceDesignation", articleDesignation);
            cover.put("sourceStepCount", source.getOrDefault("steps", List.of()) instanceof List<?> steps ? steps.size() : 0);
            cover.put("sourceMaterialCount", source.getOrDefault("inputs", List.of()) instanceof List<?> inputs ? inputs.size() : 0);
            plan = new SurveillancePlan(actor.getTenant(), actor, articleReference, "FOR-MI-005",
                    articleReference, articleDesignation, "00", today, json(cover),
                    json(List.of(Map.of(
                            "id", UUID.randomUUID().toString(),
                            "revision", "00",
                            "description", "Création depuis l'étude AMDEC " + study.study().title(),
                            "performedBy", actor.getDisplayName(),
                            "approvedBy", "",
                            "date", today.toString()))),
                    json(rows));
            plan.setFmeaSource(studyId, study.study().revision());
        } else if (added > 0) {
            plan.update(plan.getPlanNumber(), plan.getFormReference(), plan.getArticleReference(),
                    plan.getArticleDesignation(), nextRevision(plan.getRevision()), today,
                    plan.getCoverData(), json(appendHistory(plan.getHistoryData(), actor, today, added)),
                    json(rows), actor);
            plan.setFmeaSource(studyId, study.study().revision());
        }
        SurveillancePlan saved = plans.save(plan);
        audit.record(actor.getTenant(), actor, created ? "CREATE" : "UPDATE", "SURVEILLANCE_PLAN",
                saved.getId().toString(), "Génération depuis l'étude AMDEC " + study.study().title(), servletRequest);
        return new GenerationResult(saved.getId(), saved.getRevision(), added, !created && added == 0);
    }

    @GetMapping("/api/v1/surveillance-plans/{planId}/checks")
    public List<CheckIssue> checks(@PathVariable UUID planId, HttpSession session) {
        AppUser actor = auth.currentUser(session);
        SurveillancePlan plan = visiblePlan(planId, actor);
        List<Map<String, Object>> rows = readRows(plan.getRowsData());
        List<CheckIssue> issues = new ArrayList<>();
        Set<String> linkedRiskIds = new HashSet<>();
        for (int index = 0; index < rows.size(); index++) {
            Map<String, Object> row = rows.get(index);
            int sheetRow = index + 7;
            String sourceId = text(row.get("sourceAmdecRowId"));
            String ap = text(row.get("sourceAp"));
            String characteristicClass = text(row.get("criticality"));
            boolean critical = "H".equals(ap) || Boolean.TRUE.equals(row.get("criticality"))
                    || ("CS".equalsIgnoreCase(characteristicClass) || "CSR".equalsIgnoreCase(characteristicClass));
            if (sourceId.isBlank()) {
                issues.add(new CheckIssue("WARNING", "", "Ligne " + sheetRow, "Cette ligne n'est pas liée à une ligne AMDEC."));
            } else {
                linkedRiskIds.add(sourceId);
            }
            requireCell(issues, row, "characteristicNo", "D" + sheetRow, "N° caractéristique manquant.", true);
            if (critical) {
                requireSpecification(issues, row, "productSpecification", "H" + sheetRow,
                        "Spécification produit requise pour une ligne H/CS.");
                requireSpecification(issues, row, "processSpecification", "I" + sheetRow,
                        "Spécification processus requise pour une ligne H/CS.");
            }
            requireCell(issues, row, "measurementMethod", "J" + sheetRow, "Méthode de mesure manquante.", true);
            requireCell(issues, row, "sampleSize", "K" + sheetRow, "Taille d'échantillon manquante.", true);
            if (text(row.get("sampleSize")).matches("(?i).*FOR[-/].*")) {
                issues.add(new CheckIssue("ERROR", "K" + sheetRow, text(row.get("sampleSize")), "La référence de formulaire doit être en colonne O, pas en K."));
            }
            requireCell(issues, row, "frequency", "L" + sheetRow, "Fréquence manquante.", true);
            if (text(row.get("frequency")).matches("\\d+")) {
                issues.add(new CheckIssue("ERROR", "L" + sheetRow, text(row.get("frequency")), "La fréquence doit préciser une unité ou une règle d'échantillonnage."));
            }
            requireCell(issues, row, "operator", "M" + sheetRow, "Responsable / contrôleur manquant.", true);
            requireCell(issues, row, "procedure", "N" + sheetRow, "Procédure ou instruction manquante.", true);
            requireCell(issues, row, "recordForm", "O" + sheetRow, "Formulaire d'enregistrement manquant.", true);
            requireCell(issues, row, "reactionPlan", "P" + sheetRow, "Plan de réaction manquant.", true);
            if (critical && (text(row.get("recordForm")).isBlank() || text(row.get("reactionPlan")).isBlank())) {
                issues.add(new CheckIssue("ERROR", "O" + sheetRow + "/P" + sheetRow, "", "Une ligne CS/CSR doit avoir un formulaire et un plan de réaction."));
            }
            String reaction = text(row.get("reactionPlan")).toLowerCase();
            if (!reaction.isBlank() && !containsAny(reaction, List.of("isoler", "bloquer", "arrêter", "arreter", "corriger", "trier", "contrôler", "controler", "requalifier", "reprendre"))) {
                issues.add(new CheckIssue("WARNING", "P" + sheetRow, reaction, "Le plan de réaction devrait préciser le confinement, la correction et la condition de reprise."));
            }
        }
        if (plan.getSourceFmeaStudyId() != null) {
            for (FmeaStudyService.RiskView risk : studies.getStudy(plan.getSourceFmeaStudyId(), actor).rows()) {
                if (("H".equals(risk.ap()) || "M".equals(risk.ap()) || isSpecial(risk.specialCharacteristic()))
                        && !linkedRiskIds.contains(risk.id().toString())) {
                    issues.add(new CheckIssue("ERROR", "", risk.id().toString(), "Risque H/M ou caractéristique spéciale sans ligne de contrôle PDS."));
                }
            }
        }
        return issues;
    }

    private Map<String, Object> toPdsRow(
            FmeaStudyService.RiskView risk,
            FmeaStudyService.StudySummary study,
            String controlType,
            String characteristicNo) {
        boolean detection = "DETECTION".equals(controlType);
        String control = detection ? risk.detectionControl() : risk.preventionControl();
        String ap = risk.ap() == null ? "" : risk.ap();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", UUID.randomUUID().toString());
        row.put("stage", risk.phase());
        row.put("operationCode", risk.operationCode());
        row.put("designation", risk.operation());
        row.put("equipment", "MACHINE".equals(risk.workElementType()) ? risk.workElement() : "NA");
        row.put("characteristicNo", characteristicNo);
        row.put("productCharacteristic", detection ? risk.function() : "NA");
        row.put("processCharacteristic", "NA");
        row.put("criticality", value(risk.specialCharacteristic(), "NA"));
        row.put("productSpecification", value(risk.productSpecification(), "NA"));
        row.put("processSpecification", value(risk.processSpecification(), "NA"));
        row.put("measurementMethod", detection
                ? value(risk.detectionControlType(), "Type de contrôle à définir") + " — " + control : control);
        row.put("sampleSize", "H".equals(ap) ? "100 % si automatisable; sinon prélèvement renforcé (suggestion)"
                : "M".equals(ap) ? "Première pièce" : "Selon plan d'échantillonnage");
        row.put("frequency", "H".equals(ap) ? "Chaque démarrage + périodique (suggestion)"
                : "M".equals(ap) ? "Chaque démarrage et chaque lot (suggestion)" : "Chaque lot (suggestion)");
        row.put("operator", "Responsable à définir");
        row.put("procedure", "À définir");
        row.put("recordForm", "À définir");
        row.put("reactionPlan", "Isoler le lot suspect, corriger le réglage, contrôler à nouveau la première pièce et reprendre la production après validation Qualité.");
        row.put("sourceAmdecRowId", risk.id().toString());
        row.put("sourceControlType", controlType);
        row.put("sourceAp", ap);
        row.put("sourceStudyRevision", study.revision());
        row.put("workElementType", risk.workElementType());
        row.put("workElement", risk.workElement());
        return row;
    }

    private void requireCell(List<CheckIssue> issues, Map<String, Object> row, String key, String cell, String message, boolean rejectPlaceholder) {
        String value = text(row.get(key));
        if (value.isBlank() || (rejectPlaceholder && value.toLowerCase().contains("à définir"))) {
            issues.add(new CheckIssue("ERROR", cell, value, message));
        }
    }

    private void requireSpecification(List<CheckIssue> issues, Map<String, Object> row, String key,
                                     String cell, String message) {
        String value = text(row.get(key));
        if (value.isBlank() || "NA".equalsIgnoreCase(value) || value.toLowerCase().contains("à définir")) {
            issues.add(new CheckIssue("ERROR", cell, value, message));
        }
    }

    private SurveillancePlan visiblePlan(UUID id, AppUser actor) {
        SurveillancePlan plan = plans.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan introuvable."));
        if (!actor.getRoles().contains(UserRole.SUPERADMIN)
                && (actor.getTenant() == null || !actor.getTenant().getId().equals(plan.getTenant().getId()))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Plan introuvable.");
        }
        return plan;
    }

    private List<Map<String, Object>> appendHistory(String historyJson, AppUser actor, LocalDate today, int count) {
        try {
            List<Map<String, Object>> history = objectMapper.readValue(historyJson, ROWS_TYPE);
            history.add(Map.of(
                    "id", UUID.randomUUID().toString(),
                    "revision", nextRevision(history.isEmpty() ? "00" : text(history.getLast().get("revision"))),
                    "description", count + " ligne(s) ajoutée(s) depuis l'étude AMDEC.",
                    "performedBy", actor.getDisplayName(),
                    "approvedBy", "",
                    "date", today.toString()));
            return history;
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("L'historique PDS enregistré est invalide.", exception);
        }
    }

    private List<Map<String, Object>> readRows(String json) {
        try {
            return objectMapper.readValue(json, ROWS_TYPE);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Les lignes PDS enregistrées sont invalides.", exception);
        }
    }

    private String json(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Impossible de produire les données PDS.", exception);
        }
    }

    private Map<String, Object> sourceMap(Object value) {
        return value instanceof Map<?, ?> map ? objectMapper.convertValue(map, new TypeReference<>() {}) : Map.of();
    }

    private String value(Object value, String fallback) {
        String text = text(value);
        return text.isBlank() ? fallback : text;
    }

    private String text(Object value) {
        return value == null ? "" : value.toString().trim();
    }

    private String nextRevision(String revision) {
        try {
            return String.format("%02d", Integer.parseInt(revision) + 1);
        } catch (NumberFormatException exception) {
            return revision + "-1";
        }
    }

    private boolean containsAny(String text, List<String> words) {
        return words.stream().anyMatch(text::contains);
    }

    private boolean isSpecial(String value) {
        return value != null && !value.isBlank() && !"NA".equalsIgnoreCase(value);
    }

    public record GenerationResult(UUID planId, String revision, int generatedRows, boolean alreadyCurrent) {
    }

    public record CheckIssue(String severity, String cell, String value, String message) {
    }
}
