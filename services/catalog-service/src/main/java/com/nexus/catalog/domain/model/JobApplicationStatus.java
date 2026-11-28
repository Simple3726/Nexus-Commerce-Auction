package com.nexus.catalog.domain.model;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Canonical lifecycle statuses for job applications in BE2-04.
 * Aligned with Flyway V18 constraint {@code ck_job_applications_status}
 * and partial unique index {@code uq_job_applications_active_product_applicant}.
 */
public enum JobApplicationStatus {
    PENDING,
    REVIEWING,
    SHORTLISTED,
    REJECTED,
    ACCEPTED,
    WITHDRAWN;

    /**
     * Statuses considered active in {@code uq_job_applications_active_product_applicant}.
     * Re-application is permitted only after REJECTED or WITHDRAWN.
     */
    public static final Set<JobApplicationStatus> ACTIVE_STATUSES = Set.of(
            PENDING, REVIEWING, SHORTLISTED, ACCEPTED
    );

    /**
     * Statuses from which an applicant may withdraw an application (API 04).
     */
    public static final Set<JobApplicationStatus> WITHDRAWABLE_STATUSES = Set.of(
            PENDING, REVIEWING, SHORTLISTED
    );

    /**
     * Terminal states allowing no further transitions.
     */
    public static final Set<JobApplicationStatus> TERMINAL_STATUSES = Set.of(
            REJECTED, ACCEPTED, WITHDRAWN
    );

    private static final Map<JobApplicationStatus, Set<JobApplicationStatus>> SELLER_OR_ADMIN_TRANSITIONS;

    static {
        Map<JobApplicationStatus, Set<JobApplicationStatus>> map = new EnumMap<>(JobApplicationStatus.class);
        map.put(PENDING, EnumSet.of(REVIEWING, SHORTLISTED, REJECTED));
        map.put(REVIEWING, EnumSet.of(SHORTLISTED, ACCEPTED, REJECTED));
        map.put(SHORTLISTED, EnumSet.of(ACCEPTED, REJECTED));
        map.put(REJECTED, EnumSet.noneOf(JobApplicationStatus.class));
        map.put(ACCEPTED, EnumSet.noneOf(JobApplicationStatus.class));
        map.put(WITHDRAWN, EnumSet.noneOf(JobApplicationStatus.class));
        SELLER_OR_ADMIN_TRANSITIONS = Map.copyOf(map);
    }

    public boolean isTerminal() {
        return TERMINAL_STATUSES.contains(this);
    }

    public boolean isActiveForUniqueness() {
        return ACTIVE_STATUSES.contains(this);
    }

    public boolean canApplicantWithdraw() {
        return WITHDRAWABLE_STATUSES.contains(this);
    }

    /**
     * Evaluates whether transitioning from {@code this} status to {@code target}
     * is permitted for the given actor role.
     *
     * @param target      desired next status
     * @param isApplicant true when the caller is the applicant (API 04 withdraw only),
     *                    false when the caller is the listing seller owner or an admin (API 06)
     */
    public boolean canTransitionTo(JobApplicationStatus target, boolean isApplicant) {
        if (target == null || target == this) {
            return false;
        }
        if (isApplicant) {
            return target == WITHDRAWN && WITHDRAWABLE_STATUSES.contains(this);
        }
        return SELLER_OR_ADMIN_TRANSITIONS
                .getOrDefault(this, Set.of())
                .contains(target);
    }
}
