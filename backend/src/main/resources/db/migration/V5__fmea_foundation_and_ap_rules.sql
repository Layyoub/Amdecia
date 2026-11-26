CREATE TABLE ap_table_version (
    version VARCHAR(100) PRIMARY KEY,
    source VARCHAR(500) NOT NULL,
    verification_status VARCHAR(20) NOT NULL CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED')),
    active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE ap_rule (
    id UUID PRIMARY KEY,
    severity_min INTEGER NOT NULL CHECK (severity_min BETWEEN 1 AND 10),
    severity_max INTEGER NOT NULL CHECK (severity_max BETWEEN severity_min AND 10),
    occ_min INTEGER NOT NULL CHECK (occ_min BETWEEN 1 AND 10),
    occ_max INTEGER NOT NULL CHECK (occ_max BETWEEN occ_min AND 10),
    det_min INTEGER NOT NULL CHECK (det_min BETWEEN 1 AND 10),
    det_max INTEGER NOT NULL CHECK (det_max BETWEEN det_min AND 10),
    ap VARCHAR(1) NOT NULL CHECK (ap IN ('H', 'M', 'L')),
    table_version VARCHAR(100) NOT NULL REFERENCES ap_table_version(version) ON DELETE CASCADE
);
CREATE INDEX idx_ap_rule_version ON ap_rule(table_version);

CREATE TABLE rating_criteria (
    dimension VARCHAR(1) NOT NULL CHECK (dimension IN ('S', 'O', 'D')),
    level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 10),
    label VARCHAR(120) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    table_version VARCHAR(100) NOT NULL,
    PRIMARY KEY (dimension, level, table_version)
);

CREATE TABLE effect_catalogue (
    id UUID PRIMARY KEY,
    tenant_id UUID REFERENCES tenant(id),
    category VARCHAR(100) NOT NULL,
    description VARCHAR(500) NOT NULL,
    suggested_severity INTEGER CHECK (suggested_severity BETWEEN 1 AND 10),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE control_catalogue (
    id UUID PRIMARY KEY,
    tenant_id UUID REFERENCES tenant(id),
    control_type VARCHAR(20) NOT NULL CHECK (control_type IN ('PREVENTION', 'DETECTION')),
    name VARCHAR(180) NOT NULL,
    description VARCHAR(1000) NOT NULL,
    suggested_rating_min INTEGER CHECK (suggested_rating_min BETWEEN 1 AND 10),
    suggested_rating_max INTEGER CHECK (suggested_rating_max BETWEEN suggested_rating_min AND 10),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE sampling_rule (
    id UUID PRIMARY KEY,
    rule_version VARCHAR(100) NOT NULL,
    ap VARCHAR(1) NOT NULL CHECK (ap IN ('H', 'M', 'L')),
    special_characteristic BOOLEAN,
    control_type VARCHAR(20) CHECK (control_type IN ('PREVENTION', 'DETECTION')),
    sample_size VARCHAR(100) NOT NULL,
    frequency VARCHAR(180) NOT NULL,
    is_suggestion BOOLEAN NOT NULL DEFAULT TRUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE fmea_study (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenant(id),
    article_id UUID REFERENCES article(id),
    synoptique_id UUID REFERENCES synoptique(id),
    title VARCHAR(500) NOT NULL,
    study_type VARCHAR(20) NOT NULL CHECK (study_type IN ('PROCESS', 'PRODUCT', 'MACHINE')),
    process_item VARCHAR(500) NOT NULL,
    source_snapshot VARCHAR(1000000) NOT NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN ('DRAFT', 'IN_PROGRESS', 'RESULTS_DOCUMENTED', 'VALIDATED', 'ARCHIVED')),
    current_step INTEGER NOT NULL DEFAULT 1 CHECK (current_step BETWEEN 1 AND 7),
    revision VARCHAR(40) NOT NULL DEFAULT '00',
    revision_date DATE,
    created_by UUID NOT NULL REFERENCES app_user(id),
    updated_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_fmea_study_tenant_updated ON fmea_study(tenant_id, updated_at DESC);

CREATE TABLE fmea_phase (
    id UUID PRIMARY KEY,
    study_id UUID NOT NULL REFERENCES fmea_study(id) ON DELETE CASCADE,
    name VARCHAR(180) NOT NULL,
    display_order INTEGER NOT NULL,
    UNIQUE (study_id, display_order)
);

CREATE TABLE fmea_operation (
    id UUID PRIMARY KEY,
    phase_id UUID NOT NULL REFERENCES fmea_phase(id) ON DELETE CASCADE,
    operation_code VARCHAR(40) NOT NULL,
    designation VARCHAR(500) NOT NULL,
    process_item VARCHAR(500) NOT NULL,
    function_text VARCHAR(2000) NOT NULL,
    requirement_text VARCHAR(2000) NOT NULL,
    display_order INTEGER NOT NULL
);
CREATE INDEX idx_fmea_operation_code ON fmea_operation(operation_code);

CREATE TABLE fmea_work_element (
    id UUID PRIMARY KEY,
    operation_id UUID NOT NULL REFERENCES fmea_operation(id) ON DELETE CASCADE,
    category VARCHAR(20) NOT NULL CHECK (category IN ('MANPOWER', 'MACHINE', 'MATERIAL', 'METHOD', 'ENVIRONMENT')),
    designation VARCHAR(500) NOT NULL,
    function_text VARCHAR(2000) NOT NULL,
    display_order INTEGER NOT NULL
);

CREATE TABLE fmea_failure_mode (
    id UUID PRIMARY KEY,
    work_element_id UUID NOT NULL REFERENCES fmea_work_element(id) ON DELETE CASCADE,
    description VARCHAR(2000) NOT NULL,
    review_status VARCHAR(20) NOT NULL DEFAULT 'CURRENT' CHECK (review_status IN ('CURRENT', 'TO_REVIEW')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE fmea_effect (
    id UUID PRIMARY KEY,
    failure_mode_id UUID NOT NULL REFERENCES fmea_failure_mode(id) ON DELETE CASCADE,
    effect_level VARCHAR(20) NOT NULL CHECK (effect_level IN ('PLANT', 'NEXT_PLANT', 'END_USER')),
    description VARCHAR(2000) NOT NULL,
    severity INTEGER CHECK (severity BETWEEN 1 AND 10),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE fmea_cause (
    id UUID PRIMARY KEY,
    failure_mode_id UUID NOT NULL REFERENCES fmea_failure_mode(id) ON DELETE CASCADE,
    description VARCHAR(2000) NOT NULL,
    prevention_control VARCHAR(2000) NOT NULL,
    occurrence INTEGER CHECK (occurrence BETWEEN 1 AND 10),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE fmea_risk (
    id UUID PRIMARY KEY,
    cause_id UUID NOT NULL REFERENCES fmea_cause(id) ON DELETE CASCADE,
    effect_id UUID NOT NULL REFERENCES fmea_effect(id) ON DELETE CASCADE,
    detection_control VARCHAR(2000) NOT NULL,
    detection_control_type VARCHAR(120) NOT NULL,
    severity INTEGER CHECK (severity BETWEEN 1 AND 10),
    occurrence INTEGER CHECK (occurrence BETWEEN 1 AND 10),
    detection INTEGER CHECK (detection BETWEEN 1 AND 10),
    ap VARCHAR(1) CHECK (ap IN ('H', 'M', 'L')),
    ap_table_version VARCHAR(100) REFERENCES ap_table_version(version),
    special_characteristic VARCHAR(40) NOT NULL DEFAULT 'NA',
    product_specification VARCHAR(1000) NOT NULL DEFAULT '',
    process_specification VARCHAR(1000) NOT NULL DEFAULT '',
    review_status VARCHAR(20) NOT NULL DEFAULT 'CURRENT' CHECK (review_status IN ('CURRENT', 'TO_REVIEW')),
    residual_severity INTEGER CHECK (residual_severity BETWEEN 1 AND 10),
    residual_occurrence INTEGER CHECK (residual_occurrence BETWEEN 1 AND 10),
    residual_detection INTEGER CHECK (residual_detection BETWEEN 1 AND 10),
    residual_ap VARCHAR(1) CHECK (residual_ap IN ('H', 'M', 'L')),
    revaluation_verified_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (cause_id, effect_id)
);

CREATE TABLE fmea_action (
    id UUID PRIMARY KEY,
    risk_id UUID NOT NULL REFERENCES fmea_risk(id) ON DELETE CASCADE,
    action_type VARCHAR(20) NOT NULL CHECK (action_type IN ('PREVENTION', 'DETECTION')),
    description VARCHAR(2000) NOT NULL,
    responsible_id UUID REFERENCES app_user(id),
    responsible_name VARCHAR(180) NOT NULL DEFAULT '',
    due_date DATE,
    status VARCHAR(32) NOT NULL CHECK (status IN ('A_DEFINIR', 'PLANIFIEE', 'EN_COURS', 'REALISEE', 'VERIFIEE_EFFICACE', 'INEFFICACE', 'ANNULEE', 'ANNULATION_PROPOSEE')),
    priority VARCHAR(1) NOT NULL CHECK (priority IN ('H', 'M', 'L')),
    mandatory BOOLEAN NOT NULL DEFAULT FALSE,
    auto_generated BOOLEAN NOT NULL DEFAULT FALSE,
    open_action_key VARCHAR(16),
    effectiveness_evidence VARCHAR(4000) NOT NULL DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (risk_id, open_action_key)
);

CREATE TABLE fmea_action_history (
    id UUID PRIMARY KEY,
    action_id UUID NOT NULL REFERENCES fmea_action(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES app_user(id),
    old_status VARCHAR(32),
    new_status VARCHAR(32) NOT NULL,
    note VARCHAR(2000) NOT NULL DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE fmea_justification (
    id UUID PRIMARY KEY,
    risk_id UUID NOT NULL REFERENCES fmea_risk(id) ON DELETE CASCADE,
    reason VARCHAR(2000) NOT NULL,
    author_id UUID NOT NULL REFERENCES app_user(id),
    approver_id UUID REFERENCES app_user(id),
    approved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE characteristic (
    id UUID PRIMARY KEY,
    study_id UUID NOT NULL REFERENCES fmea_study(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    characteristic_type VARCHAR(20) NOT NULL CHECK (characteristic_type IN ('PRODUCT', 'PROCESS')),
    description VARCHAR(1000) NOT NULL,
    unit VARCHAR(80) NOT NULL DEFAULT '',
    product_specification VARCHAR(1000) NOT NULL DEFAULT '',
    process_specification VARCHAR(1000) NOT NULL DEFAULT '',
    special_classification VARCHAR(40) NOT NULL DEFAULT 'NA',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (study_id, code)
);

CREATE TABLE fmea_revision_log (
    id UUID PRIMARY KEY,
    study_id UUID NOT NULL REFERENCES fmea_study(id) ON DELETE CASCADE,
    revision VARCHAR(40) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    change_data VARCHAR(10000) NOT NULL,
    actor_id UUID REFERENCES app_user(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);

ALTER TABLE surveillance_plan ADD COLUMN source_fmea_study_id UUID REFERENCES fmea_study(id);
ALTER TABLE surveillance_plan ADD COLUMN source_fmea_revision VARCHAR(40);

INSERT INTO ap_table_version (version, source, verification_status, active, created_at)
VALUES (
    'SECONDARY-RELYENCE-UNVERIFIED-2026-11',
    'User-provided secondary-source AP matrix; not verified against the official AIAG-VDA handbook or errata.',
    'UNVERIFIED',
    TRUE,
    CURRENT_TIMESTAMP
);

INSERT INTO ap_rule (id, severity_min, severity_max, occ_min, occ_max, det_min, det_max, ap, table_version) VALUES
('50000000-0000-0000-0000-000000000001',1,1,1,10,1,10,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000002',2,10,1,1,1,10,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000003',2,3,2,7,1,10,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000004',2,3,8,10,1,4,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000005',2,3,8,10,5,10,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000006',4,6,2,3,1,10,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000007',4,6,4,5,1,6,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000008',4,6,4,5,7,10,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000009',4,6,6,7,1,1,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000010',4,6,6,7,2,10,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000011',4,6,8,10,1,4,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000012',4,6,8,10,5,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000013',7,8,2,3,1,4,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000014',7,8,2,3,5,10,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000015',7,8,4,5,1,6,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000016',7,8,4,5,7,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000017',7,8,6,7,1,1,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000018',7,8,6,7,2,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000019',7,8,8,10,1,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000020',9,10,2,3,1,4,'L','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000021',9,10,2,3,5,6,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000022',9,10,2,3,7,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000023',9,10,4,5,1,1,'M','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000024',9,10,4,5,2,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11'),
('50000000-0000-0000-0000-000000000025',9,10,6,10,1,10,'H','SECONDARY-RELYENCE-UNVERIFIED-2026-11');
