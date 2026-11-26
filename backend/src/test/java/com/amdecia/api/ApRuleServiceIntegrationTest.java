package com.amdecia.api;

import com.amdecia.domain.ApRuleRepository;
import com.amdecia.domain.AppUser;
import com.amdecia.domain.AppUserRepository;
import com.amdecia.domain.Tenant;
import com.amdecia.domain.TenantRepository;
import com.amdecia.domain.UserRole;
import com.amdecia.domain.SurveillancePlanRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
                "spring.datasource.url=jdbc:h2:mem:amdecia-ap-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
                "spring.datasource.username=sa",
                "spring.datasource.password=",
                "spring.jpa.hibernate.ddl-auto=validate"
        })
@AutoConfigureMockMvc
class ApRuleServiceIntegrationTest {
    @Autowired
    private ApRuleService service;

    @Autowired
    private ApRuleRepository rules;

    @Autowired
    private FmeaStudyService studies;

    @Autowired
    private FmeaRiskService risks;

    @Autowired
    private TenantRepository tenants;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private FmeaPdsController pds;

    @Autowired
    private SurveillancePlanRepository plans;

    @Autowired
    private MockMvc mockMvc;

    @Test
    void seededMatrixCoversEveryRatingExactlyOnce() {
        var seeded = rules.findByTableVersion(ApRuleService.DEFAULT_VERSION);
        assertEquals(25, seeded.size());
        ApRuleService.validateRules(seeded);
    }

    @Test
    void seededMatrixMatchesDocumentedAnchorCases() {
        assertEquals("H", service.calculate(ApRuleService.DEFAULT_VERSION, 10, 8, 1).ap());
        assertEquals("L", service.calculate(ApRuleService.DEFAULT_VERSION, 9, 2, 3).ap());
        assertEquals("L", service.calculate(ApRuleService.DEFAULT_VERSION, 1, 7, 9).ap());
        assertEquals("L", service.calculate(ApRuleService.DEFAULT_VERSION, 5, 5, 1).ap());
    }

    @Test
    void reportsSecondaryMatrixAsUnverified() {
        assertEquals("UNVERIFIED",
                service.calculate(ApRuleService.DEFAULT_VERSION, 10, 8, 1).verificationStatus());
    }

    @Test
    void createsTenantScopedStudyWithNormalizedFailureChain() {
        TestRisk testRisk = createTestRisk();
        var created = studies.getStudy(testRisk.studyId(), testRisk.actor());

        assertEquals("DRAFT", created.study().status());
        assertEquals(1, created.rows().size());
        assertEquals("OP1300", created.rows().getFirst().operationCode());
        assertEquals("Température instable", created.rows().getFirst().cause());
    }

    @Test
    void highPriorityActionIsIdempotentAndReevaluationCreatesFollowUp() {
        TestRisk testRisk = createTestRisk();
        UUID riskId = testRisk.riskId();

        var first = risks.rate(riskId, testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null);
        assertEquals("H", first.ap());
        assertEquals(true, first.action().mandatory());
        var second = risks.rate(riskId, testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null);
        assertEquals(first.action().id(), second.action().id());
        assertEquals(1, risks.actions(testRisk.studyId(), testRisk.actor()).size());

        UUID actionId = first.action().id();
        transition(testRisk.actor(), actionId, "PLANIFIEE", "", "");
        transition(testRisk.actor(), actionId, "EN_COURS", "", "");
        transition(testRisk.actor(), actionId, "REALISEE", "Mesure réalisée", "");
        var verified = transition(reviewerFor(testRisk.actor()), actionId, "VERIFIEE_EFFICACE", "Mesure vérifiée.", "Contrôle concluant");
        assertEquals("VERIFIEE_EFFICACE", verified.status());
        var reduced = risks.reevaluate(riskId, testRisk.actor(),
                new FmeaRiskService.RevaluationRequest(10, 2, 3, ApRuleService.DEFAULT_VERSION, false, ""), null);
        assertEquals("L", reduced.ap());
        assertEquals(null, reduced.action());
        var reevaluated = risks.reevaluate(riskId, testRisk.actor(),
                new FmeaRiskService.RevaluationRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION, false, ""), null);
        assertEquals("H", reevaluated.ap());
        assertNotEquals(actionId, reevaluated.action().id());
    }

    @Test
    void rejectsEffectiveVerificationWithoutEvidence() {
        TestRisk testRisk = createTestRisk();
        var action = risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null).action();
        transition(testRisk.actor(), action.id(), "PLANIFIEE", "", "");
        transition(testRisk.actor(), action.id(), "EN_COURS", "", "");
        transition(testRisk.actor(), action.id(), "REALISEE", "Compte rendu", "");

        assertThrows(ResponseStatusException.class,
                () -> risks.transitionAction(action.id(), reviewerFor(testRisk.actor()),
                        new FmeaRiskService.TransitionRequest("VERIFIEE_EFFICACE", "", ""), null));
    }

    @Test
    void actionBoardIsTenantScopedAndIncludesProcessContext() {
        TestRisk testRisk = createTestRisk();
        var action = risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null).action();

        var board = risks.boardActions(testRisk.actor());
        var boardAction = board.stream().filter(item -> item.id().equals(action.id())).findFirst().orElseThrow();

        assertEquals("PFMEA Capot DN15", boardAction.studyTitle());
        assertEquals("OP1300", boardAction.operationCode());
        assertEquals("Injection pièce", boardAction.operation());
        assertEquals("MACHINE", boardAction.workElementType());
        assertEquals("Cote incorrecte", boardAction.failureMode());
        assertEquals(1, board.size());

        Tenant otherTenant = tenants.save(new Tenant("Autre organisation", "AUTRE-" + UUID.randomUUID()));
        AppUser otherActor = users.save(new AppUser(
                "other-" + UUID.randomUUID() + "@example.test", "Autre", "not-a-real-password-hash",
                java.util.Set.of(UserRole.EDITOR), otherTenant));
        assertTrue(risks.boardActions(otherActor).isEmpty());
    }

    @Test
    void effectivenessReviewRequiresAdminAndMovesActionOutOfReviewQueue() {
        TestRisk testRisk = createTestRisk();
        var action = risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null).action();
        transition(testRisk.actor(), action.id(), "PLANIFIEE", "", "");
        transition(testRisk.actor(), action.id(), "EN_COURS", "", "");
        assertThrows(ResponseStatusException.class,
                () -> transition(testRisk.actor(), action.id(), "REALISEE", "", ""));
        transition(testRisk.actor(), action.id(), "REALISEE", "Mesure réalisée", "");

        AppUser reviewer = reviewerFor(testRisk.actor());
        assertThrows(ResponseStatusException.class, () -> risks.reviewActions(testRisk.actor()));
        assertThrows(ResponseStatusException.class, () -> transition(
                testRisk.actor(), action.id(), "VERIFIEE_EFFICACE", "Preuve contrôlée", ""));
        assertEquals(1, risks.reviewActions(reviewer).size());

        var verified = transition(reviewer, action.id(), "VERIFIEE_EFFICACE", "Preuve contrôlée", "");

        assertEquals("VERIFIEE_EFFICACE", verified.status());
        assertTrue(risks.reviewActions(reviewer).isEmpty());
    }

    @Test
    void rejectingEffectivenessRequiresReviewerReason() {
        TestRisk testRisk = createTestRisk();
        var action = risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null).action();
        transition(testRisk.actor(), action.id(), "PLANIFIEE", "", "");
        transition(testRisk.actor(), action.id(), "EN_COURS", "", "");
        transition(testRisk.actor(), action.id(), "REALISEE", "Rapport de contrôle", "");
        AppUser reviewer = reviewerFor(testRisk.actor());

        assertThrows(ResponseStatusException.class,
                () -> transition(reviewer, action.id(), "INEFFICACE", "", ""));
        assertEquals("INEFFICACE",
                transition(reviewer, action.id(), "INEFFICACE", "", "Résultat hors tolérance").status());
    }

    @Test
    void phaseFourRoutesServeScopedActionsAndProcessReviewDecisions() throws Exception {
        TestRisk testRisk = createTestRisk();
        var action = risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null).action();
        transition(testRisk.actor(), action.id(), "PLANIFIEE", "", "");
        transition(testRisk.actor(), action.id(), "EN_COURS", "", "");
        transition(testRisk.actor(), action.id(), "REALISEE", "Rapport de contrôle signé", "");

        MockHttpSession editorSession = sessionFor(testRisk.actor());
        mockMvc.perform(get("/api/v1/actions/board").session(editorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(action.id().toString()))
                .andExpect(jsonPath("$[0].operationCode").value("OP1300"));

        AppUser reviewer = reviewerFor(testRisk.actor());
        MockHttpSession reviewerSession = sessionFor(reviewer);
        mockMvc.perform(get("/api/v1/actions/reviews").session(reviewerSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].effectivenessEvidence").value("Rapport de contrôle signé"));
        mockMvc.perform(patch("/api/v1/actions/{id}/transition", action.id())
                        .session(reviewerSession)
                        .contentType("application/json")
                        .content("""
                                {"status":"VERIFIEE_EFFICACE","evidence":"Rapport de contrôle signé","note":"Validé"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VERIFIEE_EFFICACE"));
    }

    @Test
    void preventsImprovingOccurrenceOrDetectionBeforeEffectiveActionEvidence() {
        TestRisk testRisk = createTestRisk();
        risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(8, 6, 6, ApRuleService.DEFAULT_VERSION), null);
        assertThrows(ResponseStatusException.class, () -> risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(8, 4, 5, ApRuleService.DEFAULT_VERSION), null));
    }

    @Test
    void generatesTraceablePdsRowsIdempotently() {
        TestRisk testRisk = createTestRisk();
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(AuthController.SESSION_USER, testRisk.actor().getId().toString());
        var first = pds.generate(testRisk.studyId(), session, new MockHttpServletRequest());
        var second = pds.generate(testRisk.studyId(), session, new MockHttpServletRequest());

        assertEquals(2, first.generatedRows());
        assertEquals(first.planId(), second.planId());
        assertEquals(true, second.alreadyCurrent());
        var plan = plans.findById(first.planId()).orElseThrow();
        assertEquals(testRisk.studyId(), plan.getSourceFmeaStudyId());
        String rows = jdbc.queryForObject("SELECT rows_data FROM surveillance_plan WHERE id=?",
                String.class, first.planId());
        assertEquals(2, rows.split("\"sourceAmdecRowId\"", -1).length - 1);
    }

    @Test
    void appendsRiskToExistingOperationWithoutDuplicatingItsStructure() {
        TestRisk testRisk = createTestRisk();
        var appended = studies.addRisk(testRisk.studyId(), testRisk.actor(), new FmeaStudyService.RiskInput(
                "Injection", "OP1300", "Injection pièce", "Capot DN15", "Former la pièce",
                "Cote conforme", "MACHINE", "Presse", "Régler la machine", "PLANT",
                "Pièce fragile", 7, "Fissure", "Matière fragilisée", 3,
                "Paramètre machine défini", "Contrôle dimensionnel", "Pied à coulisse", 5,
                null, null, "NA", "50,7 ± 0,13 mm", "Température nominale"));

        assertEquals(2, studies.getStudy(testRisk.studyId(), testRisk.actor()).rows().size());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM fmea_phase WHERE study_id=?",
                Integer.class, testRisk.studyId()));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM fmea_operation WHERE phase_id IN "
                        + "(SELECT id FROM fmea_phase WHERE study_id=?)", Integer.class, testRisk.studyId()));
        assertEquals("Matière fragilisée", appended.cause());
    }

    @Test
    void enforcesSevenStepOrderAndBlocksResultsUntilHighActionIsEffective() {
        TestRisk testRisk = createTestRisk();
        assertThrows(ResponseStatusException.class,
                () -> studies.completeStep(testRisk.studyId(), 2, testRisk.actor()));
        for (int step = 1; step <= 4; step++) {
            var result = studies.completeStep(testRisk.studyId(), step, testRisk.actor());
            assertEquals(step + 1, result.currentStep());
        }
        var rating = risks.rate(testRisk.riskId(), testRisk.actor(),
                new FmeaRiskService.RatingRequest(10, 8, 1, ApRuleService.DEFAULT_VERSION), null);
        studies.completeStep(testRisk.studyId(), 5, testRisk.actor());
        studies.completeStep(testRisk.studyId(), 6, testRisk.actor());
        var blocked = studies.completeStep(testRisk.studyId(), 7, testRisk.actor());
        assertEquals(1, blocked.issues().size());

        transition(testRisk.actor(), rating.action().id(), "PLANIFIEE", "", "");
        transition(testRisk.actor(), rating.action().id(), "EN_COURS", "", "");
        transition(testRisk.actor(), rating.action().id(), "REALISEE", "Rapport de contrôle", "");
        transition(reviewerFor(testRisk.actor()), rating.action().id(), "VERIFIEE_EFFICACE", "Preuve disponible", "");
        var completed = studies.completeStep(testRisk.studyId(), 7, testRisk.actor());
        assertEquals(true, completed.studyCompleted());
        assertEquals("RESULTS_DOCUMENTED", studies.getStudy(testRisk.studyId(), testRisk.actor()).study().status());
    }

    private TestRisk createTestRisk() {
        String suffix = java.util.UUID.randomUUID().toString().substring(0, 8);
        Tenant tenant = tenants.save(new Tenant("AMDEC test " + suffix, "AMDEC-" + suffix));
        AppUser actor = users.save(new AppUser(
                "quality-" + suffix + "@example.test", "Qualité", "not-a-real-password-hash",
                java.util.Set.of(UserRole.EDITOR), tenant));
        var risk = new FmeaStudyService.RiskInput(
                "Injection", "OP1300", "Injection pièce", "Capot DN15", "Former la pièce",
                "Cote conforme", "MACHINE", "Presse", "Régler la machine", "PLANT",
                "Pièce hors tolérance", 8, "Cote incorrecte", "Température instable", 4,
                "Paramètre machine défini", "Contrôle dimensionnel", "Pied à coulisse", 6,
                null, null, "NA", "50,7 ± 0,13 mm", "Température nominale");
        var request = new FmeaStudyService.StudyRequest(
                "PFMEA Capot DN15", "Capot DN15", "PROCESS", null, null,
                java.util.Map.of("source", "integration-test"), java.util.List.of(risk));
        var created = studies.create(actor, request);
        return new TestRisk(created.study().id(), created.rows().getFirst().id(), actor);
    }

    private FmeaRiskService.ActionView transition(
            AppUser actor, UUID actionId, String status, String evidence, String note) {
        return risks.transitionAction(actionId, actor,
                new FmeaRiskService.TransitionRequest(status, evidence, note), null);
    }

    private AppUser reviewerFor(AppUser actor) {
        return users.save(new AppUser(
                "reviewer-" + UUID.randomUUID() + "@example.test", "Approbateur", "not-a-real-password-hash",
                java.util.Set.of(UserRole.ADMIN), actor.getTenant()));
    }

    private MockHttpSession sessionFor(AppUser actor) {
        MockHttpSession session = new MockHttpSession();
        session.setAttribute(AuthController.SESSION_USER, actor.getId().toString());
        return session;
    }

    private record TestRisk(UUID studyId, UUID riskId, AppUser actor) {
    }
}
