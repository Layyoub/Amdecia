package com.amdecia.api;

import com.amdecia.domain.ApRule;
import com.amdecia.domain.ApRuleRepository;
import com.amdecia.domain.ApTableVersion;
import com.amdecia.domain.ApTableVersionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class ApRuleService {
    public static final String DEFAULT_VERSION = "SECONDARY-RELYENCE-UNVERIFIED-2026-11";

    private final ApRuleRepository rules;
    private final ApTableVersionRepository versions;

    public ApRuleService(ApRuleRepository rules, ApTableVersionRepository versions) {
        this.rules = rules;
        this.versions = versions;
    }

    @Transactional(readOnly = true)
    public List<VersionView> listVersions() {
        return versions.findAllByOrderByCreatedAtDesc().stream().map(VersionView::from).toList();
    }

    @Transactional(readOnly = true)
    public VersionRules getRules(String version) {
        ApTableVersion tableVersion = versions.findById(version)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Version de la table AP introuvable"));
        List<ApRule> versionRules = rules.findByTableVersion(version);
        validateRules(versionRules);
        return new VersionRules(VersionView.from(tableVersion), versionRules.stream()
                .map(RuleView::from).toList());
    }

    @Transactional(readOnly = true)
    public Calculation calculate(String version, int severity, int occurrence, int detection) {
        validateRating(severity, "S");
        validateRating(occurrence, "O");
        validateRating(detection, "D");
        ApTableVersion tableVersion = versions.findById(version)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Version de la table AP introuvable"));
        String priority = match(rules.findByTableVersion(version), severity, occurrence, detection);
        return new Calculation(priority, version, tableVersion.getVerificationStatus());
    }

    @Transactional
    public VersionView createVersion(String version, String source, List<RuleInput> inputs) {
        if (inputs == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La table AP ne contient aucune règle.");
        if (version == null || version.isBlank() || version.length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La version de table est obligatoire (100 caractères maximum).");
        }
        if (source == null || source.isBlank() || source.length() > 500) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La source de la table est obligatoire (500 caractères maximum).");
        }
        if (versions.existsById(version)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette version existe déjà. Créez une nouvelle version pour conserver l'historique.");
        }
        List<ApRule> converted = inputs.stream().map(input -> new ApRule(
                input.severityMin(), input.severityMax(), input.occMin(), input.occMax(),
                input.detMin(), input.detMax(), input.ap(), version)).toList();
        validateRules(converted);
        ApTableVersion saved = versions.save(new ApTableVersion(version, source, "UNVERIFIED", false));
        rules.saveAll(converted);
        return VersionView.from(saved);
    }

    @Transactional
    public VersionView importCsv(String version, String source, String csv) {
        return createVersion(version, source, parseCsv(csv));
    }

    @Transactional
    public VersionView activate(String version) {
        ApTableVersion selected = versions.findById(version)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Version de la table AP introuvable"));
        validateRules(rules.findByTableVersion(version));
        versions.findByActiveTrue().forEach(current -> current.setActive(false));
        selected.setActive(true);
        return VersionView.from(versions.save(selected));
    }

    public static String match(List<ApRule> rules, int severity, int occurrence, int detection) {
        validateRating(severity, "S");
        validateRating(occurrence, "O");
        validateRating(detection, "D");
        List<ApRule> matches = rules.stream()
                .filter(rule -> rule.matches(severity, occurrence, detection))
                .toList();
        if (matches.size() != 1) {
            throw new IllegalStateException("La table AP doit avoir exactement une règle pour S="
                    + severity + ", O=" + occurrence + ", D=" + detection + " (règles trouvées : " + matches.size() + ").");
        }
        return matches.getFirst().getAp();
    }

    public static void validateRules(List<ApRule> rules) {
        if (rules.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La table AP est vide.");
        for (ApRule rule : rules) {
            if (rule.getSeverityMin() < 1 || rule.getSeverityMax() > 10 || rule.getSeverityMin() > rule.getSeverityMax()
                    || rule.getOccMin() < 1 || rule.getOccMax() > 10 || rule.getOccMin() > rule.getOccMax()
                    || rule.getDetMin() < 1 || rule.getDetMax() > 10 || rule.getDetMin() > rule.getDetMax()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une règle AP contient des bornes invalides (échelle 1–10).");
            }
            if (!List.of("H", "M", "L").contains(rule.getAp())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une règle AP doit utiliser H, M ou L.");
            }
        }
        for (int severity = 1; severity <= 10; severity++) {
            for (int occurrence = 1; occurrence <= 10; occurrence++) {
                for (int detection = 1; detection <= 10; detection++) {
                    try {
                        match(rules, severity, occurrence, detection);
                    } catch (IllegalStateException exception) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, exception.getMessage(), exception);
                    }
                }
            }
        }
    }

    private static void validateRating(int value, String field) {
        if (value < 1 || value > 10) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, field + " doit être compris entre 1 et 10.");
        }
    }

    private static List<RuleInput> parseCsv(String csv) {
        if (csv == null || csv.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le fichier CSV est vide.");
        String[] lines = csv.replace("\uFEFF", "").split("\\R");
        List<RuleInput> result = new ArrayList<>();
        int first = 0;
        if (lines[0].toLowerCase().contains("severity_min")) first = 1;
        for (int index = first; index < lines.length; index++) {
            if (lines[index].isBlank()) continue;
            String[] cells = lines[index].split(",", -1);
            if (cells.length != 7) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Ligne CSV " + (index + 1) + " : 7 colonnes attendues (severity_min,severity_max,occ_min,occ_max,det_min,det_max,ap).");
            }
            try {
                result.add(new RuleInput(
                        Integer.parseInt(cells[0].trim()),
                        Integer.parseInt(cells[1].trim()),
                        Integer.parseInt(cells[2].trim()),
                        Integer.parseInt(cells[3].trim()),
                        Integer.parseInt(cells[4].trim()),
                        Integer.parseInt(cells[5].trim()),
                        cells[6].trim().toUpperCase()));
            } catch (NumberFormatException exception) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Ligne CSV " + (index + 1) + " : une borne de score doit être un entier.", exception);
            }
        }
        return result;
    }

    public record RuleInput(int severityMin, int severityMax, int occMin, int occMax,
                            int detMin, int detMax, String ap) {
    }

    public record RuleView(int severityMin, int severityMax, int occMin, int occMax,
                           int detMin, int detMax, String ap, String tableVersion) {
        static RuleView from(ApRule rule) {
            return new RuleView(rule.getSeverityMin(), rule.getSeverityMax(), rule.getOccMin(),
                    rule.getOccMax(), rule.getDetMin(), rule.getDetMax(), rule.getAp(), rule.getTableVersion());
        }
    }

    public record VersionView(String version, String source, String verificationStatus,
                              boolean active, Instant createdAt) {
        static VersionView from(ApTableVersion version) {
            return new VersionView(version.getVersion(), version.getSource(), version.getVerificationStatus(),
                    version.isActive(), version.getCreatedAt());
        }
    }

    public record VersionRules(VersionView version, List<RuleView> rules) {
    }

    public record Calculation(String ap, String tableVersion, String verificationStatus) {
    }
}
