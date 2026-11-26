package com.amdecia.api;

import com.amdecia.domain.AppUser;
import com.amdecia.domain.UserRole;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class ApRuleController {
    private final ApRuleService service;
    private final AuthController auth;

    public ApRuleController(ApRuleService service, AuthController auth) {
        this.service = service;
        this.auth = auth;
    }

    @GetMapping("/ap-rules/versions")
    public List<ApRuleService.VersionView> versions(HttpSession session) {
        auth.currentUser(session);
        return service.listVersions();
    }

    @GetMapping("/ap-rules/{version}")
    public ApRuleService.VersionRules rules(@PathVariable String version, HttpSession session) {
        auth.currentUser(session);
        return service.getRules(version);
    }

    @GetMapping("/ap-rules/calculate")
    public ApRuleService.Calculation calculate(
            @RequestParam String version,
            @RequestParam int severity,
            @RequestParam int occurrence,
            @RequestParam int detection,
            HttpSession session) {
        auth.currentUser(session);
        return service.calculate(version, severity, occurrence, detection);
    }

    @PutMapping("/admin/ap-rules/{version}")
    public ApRuleService.VersionView createVersion(
            @PathVariable String version,
            @Valid @RequestBody RuleSetRequest request,
            HttpSession session) {
        requireAdministrator(session);
        return service.createVersion(version, request.source(), request.rules());
    }

    @PostMapping(value = "/admin/ap-rules/{version}/csv", consumes = MediaType.TEXT_PLAIN_VALUE)
    public ApRuleService.VersionView importCsv(
            @PathVariable String version,
            @RequestParam @NotBlank String source,
            @RequestBody String csv,
            HttpSession session) {
        requireAdministrator(session);
        return service.importCsv(version, source, csv);
    }

    @PostMapping("/admin/ap-rules/{version}/activate")
    public ApRuleService.VersionView activate(@PathVariable String version, HttpSession session) {
        requireAdministrator(session);
        return service.activate(version);
    }

    private void requireAdministrator(HttpSession session) {
        AppUser actor = auth.currentUser(session);
        if (!actor.getRoles().contains(UserRole.ADMIN) && !actor.getRoles().contains(UserRole.SUPERADMIN)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul un administrateur peut gérer les versions AP.");
        }
    }

    public record RuleSetRequest(@NotBlank String source, @NotNull @Valid List<ApRuleService.RuleInput> rules) {
    }
}
