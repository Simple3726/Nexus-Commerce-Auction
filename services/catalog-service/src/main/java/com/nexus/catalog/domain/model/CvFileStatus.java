package com.nexus.catalog.domain.model;

/**
 * Lifecycle states of an uploaded CV object tracked in {@code job_application_cv_files}.
 * Aligned with Flyway V18 constraint {@code ck_job_application_cv_files_status}.
 */
public enum CvFileStatus {
    UPLOADED,
    ATTACHED,
    DELETED
}
