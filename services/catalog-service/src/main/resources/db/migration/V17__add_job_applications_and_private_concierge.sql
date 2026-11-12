-- =====================================================================
-- catalog-service :: V17__add_job_applications_and_private_concierge.sql
-- Database-only schema for Job Applications and Private Concierge Requests
-- =====================================================================

SET search_path TO catalog_svc, extensions, public;

-- 1. Job Applications
CREATE TABLE IF NOT EXISTS catalog_svc.job_applications (
    id           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id   UUID         NOT NULL REFERENCES catalog_svc.products(id) ON DELETE RESTRICT,
    applicant_id UUID         NOT NULL,
    full_name    VARCHAR(150) NOT NULL,
    email        VARCHAR(150) NOT NULL,
    phone        VARCHAR(30)  NOT NULL,
    cv_url       TEXT         NOT NULL,
    cover_letter TEXT,
    status       VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT ck_job_applications_full_name_not_blank CHECK (length(btrim(full_name)) > 0),
    CONSTRAINT ck_job_applications_email_not_blank     CHECK (length(btrim(email)) > 0),
    CONSTRAINT ck_job_applications_phone_not_blank     CHECK (length(btrim(phone)) > 0),
    CONSTRAINT ck_job_applications_cv_url_not_blank    CHECK (length(btrim(cv_url)) > 0),
    CONSTRAINT ck_job_applications_status_not_blank    CHECK (length(btrim(status)) > 0)
);

CREATE INDEX IF NOT EXISTS ix_job_applications_product
    ON catalog_svc.job_applications (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_job_applications_applicant
    ON catalog_svc.job_applications (applicant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_job_applications_status
    ON catalog_svc.job_applications (status);


-- 2. Private Concierge Requests
CREATE TABLE IF NOT EXISTS catalog_svc.private_concierge_requests (
    id                       UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    inquiry_code             VARCHAR(32)  NOT NULL,
    product_id               UUID         NOT NULL REFERENCES catalog_svc.products(id) ON DELETE RESTRICT,
    requester_id             UUID         NOT NULL,
    contact_name             VARCHAR(150),
    contact_phone            VARCHAR(30),
    contact_email            VARCHAR(150),
    preferred_contact_method VARCHAR(40),
    consultation_topic       VARCHAR(50),
    appointment_window       VARCHAR(150),
    nda_accepted             BOOLEAN      NOT NULL DEFAULT FALSE,
    message                  TEXT,
    status                   VARCHAR(30)  NOT NULL DEFAULT 'NEW',
    created_at               TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at               TIMESTAMPTZ  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_concierge_requests_inquiry_code        UNIQUE (inquiry_code),
    CONSTRAINT ck_concierge_inquiry_code_not_blank       CHECK (length(btrim(inquiry_code)) > 0),
    CONSTRAINT ck_concierge_contact_name_not_blank       CHECK (contact_name IS NULL OR length(btrim(contact_name)) > 0),
    CONSTRAINT ck_concierge_contact_phone_not_blank      CHECK (contact_phone IS NULL OR length(btrim(contact_phone)) > 0),
    CONSTRAINT ck_concierge_contact_email_not_blank      CHECK (contact_email IS NULL OR length(btrim(contact_email)) > 0),
    CONSTRAINT ck_concierge_contact_method_not_blank     CHECK (preferred_contact_method IS NULL OR length(btrim(preferred_contact_method)) > 0),
    CONSTRAINT ck_concierge_consultation_topic_not_blank CHECK (consultation_topic IS NULL OR length(btrim(consultation_topic)) > 0),
    CONSTRAINT ck_concierge_appointment_window_not_blank CHECK (appointment_window IS NULL OR length(btrim(appointment_window)) > 0),
    CONSTRAINT ck_concierge_status_not_blank             CHECK (length(btrim(status)) > 0)
);

CREATE INDEX IF NOT EXISTS ix_concierge_requests_product
    ON catalog_svc.private_concierge_requests (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_concierge_requests_requester
    ON catalog_svc.private_concierge_requests (requester_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_concierge_requests_status
    ON catalog_svc.private_concierge_requests (status);

