# Decisions and current constraints

- The workspace was empty at implementation time. The required `reference/` directory and all six listed source files were not present after repeated checks of the Amdecia directory.
- The Capot AR button is currently a starter-data convenience only. It fills the known article reference/designation from the prompt and does not claim to reproduce the source workbook.
- The diagram is generated from the form model as SVG. PDF uses the browser's print-to-PDF flow. Excel is a dependency-free OOXML workbook generated in the browser, with editable tabular article, input, and operation data.
- The workbook currently does not include native Excel drawing shapes or the FOR-MI-014 header/footer/layout. No golden geometry, catalogue labels, logo, colours, or page metrics were invented where the missing files are authoritative.
- Angular 22 standalone app and Spring Boot 3.5 / Java 21 are used. H2 is the default `dev` database and PostgreSQL is the `prod` profile.
- The backend persists Article, Synoptique headers, and user accounts with fixed role names. The full normalized synoptique aggregate (revision log, signatories, step catalogue, inputs, process steps, rejects, documents, characteristics), duplicate/import endpoints, and fidelity tests remain pending.
- First superadmin creation is environment-driven rather than password-seeded. Authenticated API sessions use an HttpOnly server session cookie; privileged account management checks admin roles.

## Next implementation decision

Once `reference/` is available, extract/import its seed and logo, then replace the starter scene geometry and populate the normalized aggregate before running the fidelity checks in the build prompt.
