# Amdecia AMDEC / PDS method notes

## Scope and implementation status

This note documents the implemented workflow and separates application behavior from requirements that still need authoritative validation. The workflow currently supports tenant-scoped process-FMEA studies, sequential seven-step completion, S/O/D rating, server-side H/M/L action priority, automatic actions, evidence-gated re-evaluation, PDS generation, and PDS consistency checks.

The current implementation is a working foundation, not a released or fully standards-validated quality system. The supplied AP table is explicitly marked `UNVERIFIED`; users must not treat it as an approved production decision table.

## Seven-step workflow

The application orders planning and preparation, structure analysis, function analysis, failure analysis, risk analysis, optimization, and results documentation. The server rejects attempts to complete a later step while an earlier step is active and returns French, row-specific validation messages.

The structure follows process item → process step / operation → work element. Work elements use the 5M categories: main-d'œuvre, machine, matière, méthode, and milieu. A failure effect, failure mode, and failure cause are stored separately. Prevention and detection controls are separate fields.

## Ratings and action priority

- Severity (S), occurrence (O), and detection (D) are integers from 1 to 10.
- The backend looks up AP in a versioned database table. It does not derive AP from a product or numeric threshold.
- H is treated as mandatory action priority, M as recommended, and L as an opportunity for action. The letter is displayed with its color.
- AP rules are data-driven and can be imported as CSV. Table versions expose a verification status.
- Lower occurrence or detection ratings are rejected until an action is verified effective. A decrease in severity is only accepted through re-evaluation with evidence that the effect was actually removed.
- A re-evaluation is retained separately from the initial rating. H/M residual AP creates a follow-up action.

### AP source and verification gate

The seeded matrix is the transcription supplied by the project owner and attributed there to Relyence secondary documentation. It has exhaustive 1–10 S/O/D coverage and anchor-case tests, but it has **not** been compared cell-by-cell with the official AIAG-VDA FMEA Handbook (2019 edition) and June 2020 errata. The matrix remains `UNVERIFIED`; confirm and import the official organization-approved table before production use.

## Actions

An H or M AP creates one open automatic action per risk. Re-rating reconciles that action rather than duplicating it. Actions follow the persisted state machine from definition through planning, execution, realization, and effectiveness verification. A verification requires evidence. An effective action is the prerequisite for residual re-evaluation.

The current UI supports the main action transitions and evidence entry. Signed acceptability justifications, approver workflow, attachments, ownership catalogue, overdue tracking, and action history visualization remain open work.

## PDS generation and checks

The PDS generator creates a traceable plan from an AMDEC study and stores the source study and revision. Each risk currently yields distinct prevention-control and detection-control rows. Re-running generation is idempotent: existing source rows are retained (including manual edits), and only missing source/control pairs are appended. New rows advance the PDS revision.

Generated suggestions for sample size and frequency are application defaults, not AIAG or IATF requirements. They are labeled as suggestions and should be confirmed or edited by the organization. The PDS consistency endpoint checks required cells, source coverage, CS/CSR reaction/record fields, likely misplaced form references, and reaction-plan wording.

The editor still uses the existing browser-side workbook writer and template. Backend XLSX/PDF generation, workbook import and cell-addressed import diagnostics, imported-PDS baseline reconciliation, and pixel/structure verification against the supplied FOR-MI-005 workbook are not yet implemented.

## Reference material

The design intent is aligned to the following sources, which must be consulted by the organization before a controlled release:

- AIAG & VDA, *FMEA Handbook*, first edition (2019), Process FMEA and Action Priority guidance.
- AIAG, *Control Plan* manual (2024).
- IATF 16949:2016, including the organization's applicable customer-specific requirements and controlled procedures.
- The project owner's supplied secondary-source AP matrix and supplied FOR-MI-005 workbook.

This implementation has not independently verified copyrighted handbook tables or customer-specific requirements. It does not reproduce handbook rating-criteria tables; the UI criteria helper/catalogue remains to be implemented.

## Open points before controlled production use

1. Verify and approve the full AP table against the official handbook and errata; retain source, approver, and effective date.
2. Add editable rating criteria, effect/control catalogues, rating suggestions with provenance, special-characteristic confirmation rules, and customer symbol configuration.
3. Add signed justifications and role-based quality approval for H actions; formalize Pilote AMDEC, Qualité, and Lecteur permissions.
4. Add characteristic-level specifications and stable organization-approved characteristic numbering; make PDS generation preserve explicit overrides while surfacing source diffs.
5. Add configurable sampling rules and controlled procedure / record-form catalogues; review the shipped suggestions with Quality.
6. Implement backend XLSX/PDF import/export for both templates, validate against the exact supplied workbooks, and seed a complete demo dataset from the source FMEA workbook (including OP1600).
7. Add revision/history screens, PDS nonconformity feedback into AMDEC, dashboard coverage metrics, and PostgreSQL/Testcontainers plus browser end-to-end tests.
