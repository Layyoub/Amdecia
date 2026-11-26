# Final phase gap analysis

## What already exists

- Angular 22 standalone application, shared design tokens/UI kit, route guards, and session-based authentication.
- Spring Boot 3.5 / Java 21, Flyway, tenant-scoped users and articles, role checks, and an audit-event service.
- Article and synoptique metadata entities. The full synoptique inputs and operations are still browser-local; the API does not persist the diagram structure.
- A static `amdec-demo` with 40 illustrative rows. It is not connected to a study, rules engine, or API.
- A Plan de surveillance editor, tenant-scoped API, and browser-side XLSX writer. `surveillance_plan` currently stores header, history, and rows as opaque JSON; it has no AMDEC provenance or generated-from-AMDEC workflow.
- The supplied FMEA workbook contains `Diagram Arbre (A.Structurelle)` and `Grille AMDEC process`. The latter has 91 populated analysis rows across OP1100, OP1200, OP1300, OP1400, OP1500, and OP1600. The supplied PDS reference is a one-sheet, 16-column FOR-MI-005 workbook.

## What must be extended

- Keep the existing tenant, user, article, synoptique, audit, and surveillance-plan entities. Add normalized FMEA study/structure/failure/action/rating data and source links; do not create duplicate identity, tenant, or PDS-header tables.
- Extend authorization to quality and FMEA-pilot workflows while preserving the existing admin/editor/viewer behavior.
- Replace the static AMDEC demo with a persistent seven-step process-FMEA workflow. The earlier `AMDEC-Digital-Conception.md` describes legacy RPN thresholds; this final brief explicitly supersedes it with AIAG-VDA action priority (H/M/L).
- Generate traceable PDS controls from AMDEC rows, retaining the current PDS editor and adapting the export to the named reference workbook. Current PDS rows have no source FMEA row or consistency checks.

## Delivered in the current implementation stage

1. Versioned database-backed AP rules, CSV import/version activation APIs, exhaustive S/O/D coverage validation, and anchor tests. The seeded secondary-source table remains clearly unverified.
2. Tenant-scoped persisted FMEA study structure, server-side AP, sequential seven-step validation, automatic action lifecycle, evidence-gated re-evaluation, and tests for action behavior and rating gates.
3. A French AMDEC study list and grid replacing the static mock, synoptique-based study creation, operation-prefill, risk entry, server-side rating, action transitions, and re-evaluation controls.
4. Traceable AMDEC-to-PDS generation with source IDs, append-only idempotence that preserves existing PDS edits, revision advancement, and a consistency-check endpoint surfaced in the PDS editor.
5. Focused H2 integration tests and an auditor-oriented method note that explicitly records unverified standards-dependent decisions.
6. Phase 4 action board across tenant-visible studies, with priority/status filters, lifecycle transitions, realization evidence, process context, and workload counters.
7. Phase 4 effectiveness review queue: only administrators can approve or reject realized actions; approval requires evidence and rejection requires a reason. The queue is backed by the existing action state/history records.

## Remaining work

1. Rating criteria tables, effect/control catalogues, sourced suggestions, characteristic-level specification data, confirmed CS/CSR workflow, and signed justifications.
2. Full PDS/AP revision diff and approval workflow, form/catalogue administration, and PDS nonconformity feedback into AMDEC.
3. Backend XLSX/PDF generation and workbook import/validation for both templates; exact visual/structural verification against the supplied templates; source workbook demo-data import.
4. Action history UI, API documentation, PostgreSQL/Testcontainers coverage, and browser end-to-end tests.

## Constraints and verification gates

- The user-provided AP matrix is attributed to a secondary source and is explicitly not yet verified against the official AIAG-VDA handbook/errata. It may be kept as a clearly **unverified** imported rule-table version for development, but must not be represented as officially verified or approved for production until that source check is completed.
- The workbook includes OP1600 although the brief's demo acceptance phrase names OP1100–OP1500; preserve source operations rather than silently dropping OP1600.
- The attached reference PDS is `PDS_ST010621_254012537--C.xlsx`. The existing browser exporter/template came from an earlier workbook, so its layout and header offsets must be checked before reuse.
- Synoptique structure is not yet server-persisted. AMDEC/PDS source links must therefore use a stable stored snapshot or add durable synoptique child data before relying on cross-device generation.
- The source synoptique remains browser-local; AMDEC stores its selected source snapshot for persistence and cross-session PDS generation.
