package com.amdecia.api;

import com.amdecia.domain.AppUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class FmeaRiskController {
    private final FmeaRiskService risks;
    private final AuthController auth;

    public FmeaRiskController(FmeaRiskService risks, AuthController auth) {
        this.risks = risks;
        this.auth = auth;
    }

    @PutMapping("/api/v1/fmea-rows/{id}/ratings")
    public FmeaRiskService.RatingResult rate(
            @PathVariable UUID id,
            @Valid @RequestBody FmeaRiskService.RatingRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        AppUser actor = auth.currentUser(session);
        return risks.rate(id, actor, request, servletRequest);
    }

    @PutMapping("/api/v1/fmea-rows/{id}/re-evaluation")
    public FmeaRiskService.RatingResult reevaluate(
            @PathVariable UUID id,
            @Valid @RequestBody FmeaRiskService.RevaluationRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        return risks.reevaluate(id, auth.currentUser(session), request, servletRequest);
    }

    @GetMapping("/api/v1/actions")
    public List<FmeaRiskService.ActionView> actions(
            @RequestParam UUID studyId,
            HttpSession session) {
        return risks.actions(studyId, auth.currentUser(session));
    }

    @GetMapping("/api/v1/actions/board")
    public List<FmeaRiskService.ActionBoardView> actionBoard(HttpSession session) {
        return risks.boardActions(auth.currentUser(session));
    }

    @GetMapping("/api/v1/actions/reviews")
    public List<FmeaRiskService.ActionBoardView> actionReviews(HttpSession session) {
        return risks.reviewActions(auth.currentUser(session));
    }

    @PostMapping("/api/v1/fmea-rows/{id}/actions")
    public FmeaRiskService.ActionView addManualAction(
            @PathVariable UUID id,
            @Valid @RequestBody FmeaRiskService.ManualActionRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        return risks.addManualAction(id, auth.currentUser(session), request, servletRequest);
    }

    @PatchMapping("/api/v1/actions/{id}/transition")
    public FmeaRiskService.ActionView transition(
            @PathVariable UUID id,
            @Valid @RequestBody FmeaRiskService.TransitionRequest request,
            HttpSession session,
            HttpServletRequest servletRequest) {
        return risks.transitionAction(id, auth.currentUser(session), request, servletRequest);
    }
}
