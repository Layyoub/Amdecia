CREATE TABLE tenant (
    id UUID PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    code VARCHAR(80) NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

INSERT INTO tenant (id, name, code, active, created_at)
VALUES ('00000000-0000-0000-0000-000000000001', 'Organisation principale', 'MAIN', TRUE, CURRENT_TIMESTAMP);

ALTER TABLE app_user ADD COLUMN tenant_id UUID;
ALTER TABLE app_user ADD CONSTRAINT fk_app_user_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id);
ALTER TABLE article ADD COLUMN tenant_id UUID;
ALTER TABLE article ADD CONSTRAINT fk_article_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id);
ALTER TABLE synoptique ADD COLUMN tenant_id UUID;
ALTER TABLE synoptique ADD CONSTRAINT fk_synoptique_tenant FOREIGN KEY (tenant_id) REFERENCES tenant(id);

UPDATE app_user SET tenant_id = '00000000-0000-0000-0000-000000000001';
UPDATE article SET tenant_id = '00000000-0000-0000-0000-000000000001';
UPDATE synoptique SET tenant_id = '00000000-0000-0000-0000-000000000001';

CREATE TABLE audit_event (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenant(id),
    actor_id UUID REFERENCES app_user(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id VARCHAR(80),
    details VARCHAR(1000),
    ip_address VARCHAR(80),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_audit_event_tenant_created ON audit_event(tenant_id, created_at DESC);
