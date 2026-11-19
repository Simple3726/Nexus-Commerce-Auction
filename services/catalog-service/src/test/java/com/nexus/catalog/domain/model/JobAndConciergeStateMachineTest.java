package com.nexus.catalog.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class JobAndConciergeStateMachineTest {

    @Test
    @DisplayName("JobApplicationStatus defines exact canonical enum constants and V18 active/terminal sets")
    void jobApplicationSetsMatchV18Contract() {
        assertThat(JobApplicationStatus.values()).containsExactlyInAnyOrder(
                JobApplicationStatus.PENDING,
                JobApplicationStatus.REVIEWING,
                JobApplicationStatus.SHORTLISTED,
                JobApplicationStatus.REJECTED,
                JobApplicationStatus.ACCEPTED,
                JobApplicationStatus.WITHDRAWN
        );

        assertThat(JobApplicationStatus.ACTIVE_STATUSES).containsExactlyInAnyOrder(
                JobApplicationStatus.PENDING,
                JobApplicationStatus.REVIEWING,
                JobApplicationStatus.SHORTLISTED,
                JobApplicationStatus.ACCEPTED
        );
        assertThat(JobApplicationStatus.WITHDRAWABLE_STATUSES).containsExactlyInAnyOrder(
                JobApplicationStatus.PENDING,
                JobApplicationStatus.REVIEWING,
                JobApplicationStatus.SHORTLISTED
        );
        assertThat(JobApplicationStatus.TERMINAL_STATUSES).containsExactlyInAnyOrder(
                JobApplicationStatus.REJECTED,
                JobApplicationStatus.ACCEPTED,
                JobApplicationStatus.WITHDRAWN
        );
    }

    @Test
    @DisplayName("JobApplicationStatus enforces all allowed and disallowed transitions for seller/admin and applicant")
    void jobApplicationTransitions() {
        // Applicant withdrawal allowed only from PENDING, REVIEWING, SHORTLISTED
        for (JobApplicationStatus status : JobApplicationStatus.WITHDRAWABLE_STATUSES) {
            assertThat(status.canTransitionTo(JobApplicationStatus.WITHDRAWN, true)).isTrue();
            assertThat(status.canApplicantWithdraw()).isTrue();
            assertThat(status.isTerminal()).isFalse();
        }
        // Applicant cannot transition to any non-WITHDRAWN state
        for (JobApplicationStatus source : JobApplicationStatus.values()) {
            for (JobApplicationStatus target : JobApplicationStatus.values()) {
                if (target != JobApplicationStatus.WITHDRAWN) {
                    assertThat(source.canTransitionTo(target, true)).isFalse();
                }
            }
        }

        // Seller / Admin allowed transitions
        assertAllowedSellerTargets(JobApplicationStatus.PENDING,
                EnumSet.of(JobApplicationStatus.REVIEWING, JobApplicationStatus.SHORTLISTED, JobApplicationStatus.REJECTED));
        assertAllowedSellerTargets(JobApplicationStatus.REVIEWING,
                EnumSet.of(JobApplicationStatus.SHORTLISTED, JobApplicationStatus.ACCEPTED, JobApplicationStatus.REJECTED));
        assertAllowedSellerTargets(JobApplicationStatus.SHORTLISTED,
                EnumSet.of(JobApplicationStatus.ACCEPTED, JobApplicationStatus.REJECTED));

        // Disallowed: PENDING -> ACCEPTED, SHORTLISTED -> REVIEWING, terminal states -> any
        assertThat(JobApplicationStatus.PENDING.canTransitionTo(JobApplicationStatus.ACCEPTED, false)).isFalse();
        assertThat(JobApplicationStatus.SHORTLISTED.canTransitionTo(JobApplicationStatus.REVIEWING, false)).isFalse();

        for (JobApplicationStatus terminal : JobApplicationStatus.TERMINAL_STATUSES) {
            assertThat(terminal.isTerminal()).isTrue();
            assertThat(terminal.canApplicantWithdraw()).isFalse();
            for (JobApplicationStatus target : JobApplicationStatus.values()) {
                assertThat(terminal.canTransitionTo(target, false)).isFalse();
                assertThat(terminal.canTransitionTo(target, true)).isFalse();
            }
        }
        assertThat(JobApplicationStatus.PENDING.canTransitionTo(null, false)).isFalse();
    }

    @Test
    @DisplayName("ConciergeRequestStatus uses canonical CONSULTATION_SCHEDULED and rejects invalid transitions")
    void conciergeRequestTransitions() {
        assertThat(Arrays.stream(ConciergeRequestStatus.values()).map(Enum::name))
                .containsExactlyInAnyOrder(
                        "NEW", "CONTACTED", "CONSULTATION_SCHEDULED", "CLOSED", "CANCELLED"
                )
                .doesNotContain("SCHEDULED");

        assertThat(ConciergeRequestStatus.fromInput("scheduled"))
                .isEqualTo(ConciergeRequestStatus.CONSULTATION_SCHEDULED);
        assertThat(ConciergeRequestStatus.fromInput(" CONSULTATION_SCHEDULED "))
                .isEqualTo(ConciergeRequestStatus.CONSULTATION_SCHEDULED);
        assertThatThrownBy(() -> ConciergeRequestStatus.fromInput("  "))
                .isInstanceOf(IllegalArgumentException.class);

        // Requester can cancel only NEW, CONTACTED, CONSULTATION_SCHEDULED
        for (ConciergeRequestStatus source : ConciergeRequestStatus.CANCELLABLE_STATUSES) {
            assertThat(source.canTransitionTo(ConciergeRequestStatus.CANCELLED, true)).isTrue();
            assertThat(source.canRequesterCancel()).isTrue();
            assertThat(source.isTerminal()).isFalse();
        }
        for (ConciergeRequestStatus source : ConciergeRequestStatus.values()) {
            for (ConciergeRequestStatus target : ConciergeRequestStatus.values()) {
                if (target != ConciergeRequestStatus.CANCELLED) {
                    assertThat(source.canTransitionTo(target, true)).isFalse();
                }
            }
        }

        // Seller / Admin allowed transitions
        assertAllowedConciergeSellerTargets(ConciergeRequestStatus.NEW,
                EnumSet.of(
                        ConciergeRequestStatus.CONTACTED,
                        ConciergeRequestStatus.CONSULTATION_SCHEDULED,
                        ConciergeRequestStatus.CLOSED
                ));
        assertAllowedConciergeSellerTargets(ConciergeRequestStatus.CONTACTED,
                EnumSet.of(ConciergeRequestStatus.CONSULTATION_SCHEDULED, ConciergeRequestStatus.CLOSED));
        assertAllowedConciergeSellerTargets(ConciergeRequestStatus.CONSULTATION_SCHEDULED,
                EnumSet.of(ConciergeRequestStatus.CLOSED));

        for (ConciergeRequestStatus terminal : ConciergeRequestStatus.TERMINAL_STATUSES) {
            assertThat(terminal.isTerminal()).isTrue();
            assertThat(terminal.canRequesterCancel()).isFalse();
            for (ConciergeRequestStatus target : ConciergeRequestStatus.values()) {
                assertThat(terminal.canTransitionTo(target, false)).isFalse();
                assertThat(terminal.canTransitionTo(target, true)).isFalse();
            }
        }
        assertThat(ConciergeRequestStatus.NEW.canTransitionTo(null, false)).isFalse();
    }

    private void assertAllowedSellerTargets(JobApplicationStatus source, Set<JobApplicationStatus> expectedAllowed) {
        for (JobApplicationStatus candidate : JobApplicationStatus.values()) {
            assertThat(source.canTransitionTo(candidate, false))
                    .as("%s -> %s (seller/admin)", source, candidate)
                    .isEqualTo(expectedAllowed.contains(candidate));
        }
    }

    private void assertAllowedConciergeSellerTargets(
            ConciergeRequestStatus source,
            Set<ConciergeRequestStatus> expectedAllowed
    ) {
        for (ConciergeRequestStatus candidate : ConciergeRequestStatus.values()) {
            assertThat(source.canTransitionTo(candidate, false))
                    .as("%s -> %s (seller/admin)", source, candidate)
                    .isEqualTo(expectedAllowed.contains(candidate));
        }
    }
}
