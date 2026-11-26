# Amdecia

« Du synoptique à l’AMDEC, une seule chaîne. » Phase 1 workspace for building a manufacturing synoptique.

## Run locally

Start the API with H2 in dev mode:

```sh
cd backend
mvn spring-boot:run
```

Start the Angular app in another terminal:

```sh
cd frontend
npm start
```

Open `http://localhost:4200`. The backend is available under `/api/v1`; its default `dev` profile uses a local H2 file database.

## Phase 2: plans de surveillance

Open **Plans de surveillance**, select a saved synoptique, and choose **Générer le plan**. The plan pre-fills its article details and the diagram's material names/references/forms/procedures, process steps, operation codes, phases, performer tags, and document references. Criteria, equipment, methods, sample sizes, frequencies, and other values not present in the diagram are left blank for completion. Synoptiques are saved in the current browser; the plan itself is saved to the tenant-scoped API and existing plans autosave edits. A blank plan is also available.

## Back-office and first superadmin

Roles are `SUPERADMIN`, `ADMIN`, `BACKOFFICE`, `EDITOR`, and `VIEWER`. Only admins can manage users. Create the first superadmin by setting credentials when starting the backend (the account is created once if the email is not already registered):

```sh
cd backend
AMDECIA_SUPERADMIN_EMAIL=admin@example.com \
AMDECIA_SUPERADMIN_PASSWORD='use-a-unique-password-of-12-chars-or-more' \
AMDECIA_SUPERADMIN_NAME='Amdecia Superadmin' mvn spring-boot:run
```

Open **Back-office** in the top bar and sign in with those credentials. Passwords are stored as salted PBKDF2 hashes. The seeded password is never stored in the repository; the bootstrap does nothing unless both environment variables are set.

For PostgreSQL, create a database/user and run `SPRING_PROFILES_ACTIVE=prod mvn spring-boot:run` from `backend`, setting `DATABASE_URL`, `DATABASE_USER`, and `DATABASE_PASSWORD` if needed.

## Current exports

The surveillance-plan Excel export uses the supplied workbook as its template: it retains the **Plan de surveillance** sheet layout, formatting, merged headers, print setup, and drawing controls, and exports that sheet without the cover page. Its operation rows come from the current plan. Synoptique SVG and PDF exports use the live diagram; the synoptique Excel export remains a basic editable workbook and does not reproduce the original diagram drawing.

## Reference files needed for fidelity work

The supplied surveillance-plan workbook is packaged under `frontend/public/templates/` and is used by the plan export. The remaining reference files listed in the build specification are still needed to reproduce the exact synoptique geometry, full 20-entry catalogue, and measured fidelity scripts.
