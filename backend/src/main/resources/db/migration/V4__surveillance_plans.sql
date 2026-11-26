CREATE TABLE surveillance_plan (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenant(id),
    created_by UUID NOT NULL REFERENCES app_user(id),
    updated_by UUID NOT NULL REFERENCES app_user(id),
    plan_number VARCHAR(240) NOT NULL,
    form_reference VARCHAR(80) NOT NULL,
    article_reference VARCHAR(240) NOT NULL,
    article_designation VARCHAR(500) NOT NULL,
    revision VARCHAR(40) NOT NULL,
    revision_date DATE,
    cover_data VARCHAR(1000000) NOT NULL,
    history_data VARCHAR(1000000) NOT NULL,
    rows_data VARCHAR(1000000) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_surveillance_plan_tenant_updated
    ON surveillance_plan(tenant_id, updated_at DESC);
