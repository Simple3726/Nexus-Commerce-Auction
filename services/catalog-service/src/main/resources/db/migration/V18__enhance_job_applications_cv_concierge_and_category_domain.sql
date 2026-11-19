-- =====================================================================
-- catalog-service :: V18__enhance_job_applications_cv_concierge_and_category_domain.sql
-- Task: BE2-04 - Database V18: Concurrency Constraints, CV Metadata & Category Domain
-- =====================================================================

SET search_path TO catalog_svc, extensions, public;

-- 0. Migration Safety Pre-check (Never silently delete, mutate to WITHDRAWN, or alter data)
DO $$
DECLARE
    v_dup_active_count INTEGER;
    v_invalid_job_status_count INTEGER;
    v_invalid_concierge_status_count INTEGER;
    v_cat_collision_count INTEGER;
BEGIN
    -- Check duplicate active job applications on (product_id, applicant_id)
    SELECT COUNT(*)
    INTO v_dup_active_count
    FROM (
        SELECT product_id, applicant_id
        FROM catalog_svc.job_applications
        WHERE status IN ('PENDING', 'REVIEWING', 'SHORTLISTED', 'ACCEPTED')
        GROUP BY product_id, applicant_id
        HAVING COUNT(*) > 1
    ) dup;

    IF v_dup_active_count > 0 THEN
        RAISE EXCEPTION 'BLOCKED [V18]: Found % active duplicate (product_id, applicant_id) group(s) in catalog_svc.job_applications. Remediation required.', v_dup_active_count;
    END IF;

    -- Check non-canonical job_applications status
    SELECT COUNT(*)
    INTO v_invalid_job_status_count
    FROM catalog_svc.job_applications
    WHERE status NOT IN ('PENDING', 'REVIEWING', 'SHORTLISTED', 'REJECTED', 'ACCEPTED', 'WITHDRAWN');

    IF v_invalid_job_status_count > 0 THEN
        RAISE EXCEPTION 'BLOCKED [V18]: Found % record(s) with non-canonical status in catalog_svc.job_applications. Allowed: PENDING, REVIEWING, SHORTLISTED, REJECTED, ACCEPTED, WITHDRAWN.', v_invalid_job_status_count;
    END IF;

    -- Check non-canonical private_concierge_requests status (including legacy/parallel 'SCHEDULED')
    SELECT COUNT(*)
    INTO v_invalid_concierge_status_count
    FROM catalog_svc.private_concierge_requests
    WHERE status NOT IN ('NEW', 'CONTACTED', 'CONSULTATION_SCHEDULED', 'CLOSED', 'CANCELLED');

    IF v_invalid_concierge_status_count > 0 THEN
        RAISE EXCEPTION 'BLOCKED [V18]: Found % record(s) with non-canonical status in catalog_svc.private_concierge_requests. Allowed: NEW, CONTACTED, CONSULTATION_SCHEDULED, CLOSED, CANCELLED.', v_invalid_concierge_status_count;
    END IF;

    -- Check UUID or name collision for 3 Global Root Reference Categories
    SELECT COUNT(*)
    INTO v_cat_collision_count
    FROM catalog_svc.categories
    WHERE id IN (
        'a0000000-0000-4000-8000-000000000001'::uuid,
        'a0000000-0000-4000-8000-000000000002'::uuid,
        'a0000000-0000-4000-8000-000000000003'::uuid
    )
    OR name IN ('Tuyển dụng & Việc làm', 'Bất động sản', 'Giao dịch kín & Đặc quyền');

    IF v_cat_collision_count > 0 THEN
        RAISE EXCEPTION 'BLOCKED [V18]: Found % existing category with colliding UUID or name in catalog_svc.categories. Remediation required.', v_cat_collision_count;
    END IF;
END $$;


-- 1. Job Applications: Partial Unique Index & Canonical Status Check
CREATE UNIQUE INDEX IF NOT EXISTS uq_job_applications_active_product_applicant
    ON catalog_svc.job_applications (product_id, applicant_id)
    WHERE status IN ('PENDING', 'REVIEWING', 'SHORTLISTED', 'ACCEPTED');

ALTER TABLE catalog_svc.job_applications
    DROP CONSTRAINT IF EXISTS ck_job_applications_status;

ALTER TABLE catalog_svc.job_applications
    ADD CONSTRAINT ck_job_applications_status
        CHECK (status IN ('PENDING', 'REVIEWING', 'SHORTLISTED', 'REJECTED', 'ACCEPTED', 'WITHDRAWN'));


-- 2. CV Metadata Table
CREATE TABLE IF NOT EXISTS catalog_svc.job_application_cv_files (
    id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    applicant_id      UUID          NOT NULL,
    object_key        VARCHAR(500)  NOT NULL,
    original_filename VARCHAR(150)  NOT NULL,
    content_type      VARCHAR(120)  NOT NULL,
    file_size         BIGINT        NOT NULL,
    sha256_checksum   VARCHAR(64)   NOT NULL,
    status            VARCHAR(20)   NOT NULL DEFAULT 'UPLOADED',
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMPTZ   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_job_application_cv_files_object_key
        UNIQUE (object_key),
    CONSTRAINT ck_job_application_cv_files_object_key_not_blank
        CHECK (length(btrim(object_key)) > 0),
    CONSTRAINT ck_job_application_cv_files_filename_not_blank
        CHECK (length(btrim(original_filename)) > 0),
    CONSTRAINT ck_job_application_cv_files_content_type
        CHECK (content_type IN (
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )),
    CONSTRAINT ck_job_application_cv_files_file_size
        CHECK (file_size > 0 AND file_size <= 10485760),
    CONSTRAINT ck_job_application_cv_files_sha256
        CHECK (length(btrim(sha256_checksum)) = 64),
    CONSTRAINT ck_job_application_cv_files_status
        CHECK (status IN ('UPLOADED', 'ATTACHED', 'DELETED'))
);

CREATE INDEX IF NOT EXISTS ix_job_application_cv_files_applicant
    ON catalog_svc.job_application_cv_files (applicant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_job_application_cv_files_status
    ON catalog_svc.job_application_cv_files (status);


-- 3. Job Applications: Linkage to CV Files
ALTER TABLE catalog_svc.job_applications
    ADD COLUMN IF NOT EXISTS cv_file_id UUID REFERENCES catalog_svc.job_application_cv_files(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS cv_file_name VARCHAR(150);

ALTER TABLE catalog_svc.job_applications
    DROP CONSTRAINT IF EXISTS ck_job_applications_cv_file_name_not_blank;

ALTER TABLE catalog_svc.job_applications
    ADD CONSTRAINT ck_job_applications_cv_file_name_not_blank
        CHECK (cv_file_name IS NULL OR length(btrim(cv_file_name)) > 0);

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_applications_cv_file_id
    ON catalog_svc.job_applications (cv_file_id)
    WHERE cv_file_id IS NOT NULL;


-- 4. Private Concierge: budget_range Column & Canonical Status Check
ALTER TABLE catalog_svc.private_concierge_requests
    ADD COLUMN IF NOT EXISTS budget_range VARCHAR(100);

ALTER TABLE catalog_svc.private_concierge_requests
    DROP CONSTRAINT IF EXISTS ck_concierge_budget_range_not_blank;

ALTER TABLE catalog_svc.private_concierge_requests
    ADD CONSTRAINT ck_concierge_budget_range_not_blank
        CHECK (budget_range IS NULL OR length(btrim(budget_range)) > 0);

ALTER TABLE catalog_svc.private_concierge_requests
    DROP CONSTRAINT IF EXISTS ck_concierge_status;

ALTER TABLE catalog_svc.private_concierge_requests
    ADD CONSTRAINT ck_concierge_status
        CHECK (status IN ('NEW', 'CONTACTED', 'CONSULTATION_SCHEDULED', 'CLOSED', 'CANCELLED'));


-- 5. Category Domain: domain_type Column & 3 Global Root Reference Categories
ALTER TABLE catalog_svc.categories
    ADD COLUMN IF NOT EXISTS domain_type VARCHAR(30) NOT NULL DEFAULT 'STANDARD';

ALTER TABLE catalog_svc.categories
    DROP CONSTRAINT IF EXISTS ck_categories_domain_type;

ALTER TABLE catalog_svc.categories
    ADD CONSTRAINT ck_categories_domain_type
        CHECK (domain_type IN ('STANDARD', 'JOBS', 'REAL_ESTATE', 'PRIVATE_SALES'));

CREATE INDEX IF NOT EXISTS ix_categories_domain_type
    ON catalog_svc.categories (domain_type);

INSERT INTO catalog_svc.categories (
    id, name, level, status, parent_id, scope, seller_id, domain_type, description, created_at, updated_at
) VALUES
    (
        'a0000000-0000-4000-8000-000000000001',
        'Tuyển dụng & Việc làm',
        1,
        'ACTIVE',
        NULL,
        'GLOBAL',
        NULL,
        'JOBS',
        'Danh mục gốc toàn cục cho tin tuyển dụng và cơ hội nghề nghiệp',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'a0000000-0000-4000-8000-000000000002',
        'Bất động sản',
        1,
        'ACTIVE',
        NULL,
        'GLOBAL',
        NULL,
        'REAL_ESTATE',
        'Danh mục gốc toàn cục cho bất động sản, căn hộ, biệt thự và dự án',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'a0000000-0000-4000-8000-000000000003',
        'Giao dịch kín & Đặc quyền',
        1,
        'ACTIVE',
        NULL,
        'GLOBAL',
        NULL,
        'PRIVATE_SALES',
        'Danh mục gốc toàn cục cho sản phẩm giao dịch kín cần tư vấn Private Concierge và NDA',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    );

