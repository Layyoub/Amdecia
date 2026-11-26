# Phase 1 data model

The backend establishes `Article`, `Synoptique`, and `AppUser` with UUID identifiers and timestamps. Synoptique requires an article relationship; users have salted password hashes and one or more roles. Flyway creates the PostgreSQL-compatible schema. The full planned synoptique aggregate is represented only partially in the frontend draft model for the header, incoming materials, and process steps; documents, CS characteristics, signatories, revision log, and catalogue editing are not implemented yet.

Roles are `SUPERADMIN`, `ADMIN`, `BACKOFFICE`, `EDITOR`, and `VIEWER`; `app_user_role` stores the many-to-many assignments. The intended extension relationships remain: Article 1—N Synoptique; Synoptique 1—N inputs, steps, revision logs, and signatories; RejectNode 1—N steps; attached documents belong to an input or step; Characteristic belongs to an attached CS block. Stable UUIDs and operation codes should be preserved when normalizing these child records.

## Back-office tenancy and audit

Each active organisation is represented by `Tenant`. Users, articles, and synoptique documents carry a tenant reference. A tenant administrator can only read or modify records in its own organisation. `SUPERADMIN` may access all organisations and assign a tenant when creating users.

`AuditEvent` records login, logout, and create/update/delete operations. Every event contains the tenant, optional actor, action, entity type and identifier, details, IP address, and creation timestamp. Journal entries are tenant-filtered for administrators and visible across tenants only to `SUPERADMIN`.
