package com.nexus.catalog.domain.model;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Canonical lifecycle statuses for private concierge inquiries in BE2-04.
 * Aligned with Flyway V18 constraint {@code ck_concierge_status}.
 */
public enum ConciergeRequestStatus {
    NEW,
    CONTACTED,
    CONSULTATION_SCHEDULED,
    CLOSED,
    CANCELLED;

    public static final Set<ConciergeRequestStatus> TERMINAL_STATUSES = Set.of(
            CLOSED, CANCELLED
    );

    public static final Set<ConciergeRequestStatus> CANCELLABLE_STATUSES = Set.of(
            NEW, CONTACTED, CONSULTATION_SCHEDULED
    );

    private static final Map<ConciergeRequestStatus, Set<ConciergeRequestStatus>> SELLER_OR_ADMIN_TRANSITIONS;

    static {
        Map<ConciergeRequestStatus, Set<ConciergeRequestStatus>> map = new EnumMap<>(ConciergeRequestStatus.class);
        map.put(NEW, EnumSet.of(CONTACTED, CONSULTATION_SCHEDULED, CLOSED));
        map.put(CONTACTED, EnumSet.of(CONSULTATION_SCHEDULED, CLOSED));
        map.put(CONSULTATION_SCHEDULED, EnumSet.of(CLOSED));
        map.put(CLOSED, EnumSet.noneOf(ConciergeRequestStatus.class));
        map.put(CANCELLED, EnumSet.noneOf(ConciergeRequestStatus.class));
        SELLER_OR_ADMIN_TRANSITIONS = Map.copyOf(map);
    }

    /**
     * Parses canonical names (plus legacy input alias {@code SCHEDULED} mapped to {@link #CONSULTATION_SCHEDULED}).
     */
    public static ConciergeRequestStatus fromInput(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Concierge request status must not be blank");
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if ("SCHEDULED".equals(normalized)) {
            return CONSULTATION_SCHEDULED;
        }
        return ConciergeRequestStatus.valueOf(normalized);
    }

    public boolean isTerminal() {
        return TERMINAL_STATUSES.contains(this);
    }

    public boolean canRequesterCancel() {
        return CANCELLABLE_STATUSES.contains(this);
    }

    /**
     * Evaluates whether transitioning from {@code this} status to {@code target}
     * is permitted for the given actor role.
     *
     * @param target      desired next status
     * @param isRequester true when the caller is the buyer requester (API 10 cancel only),
     *                    false when the caller is the listing seller owner or an admin (API 12)
     */
    public boolean canTransitionTo(ConciergeRequestStatus target, boolean isRequester) {
        if (target == null || target == this) {
            return false;
        }
        if (isRequester) {
            return target == CANCELLED && CANCELLABLE_STATUSES.contains(this);
        }
        return SELLER_OR_ADMIN_TRANSITIONS
                .getOrDefault(this, Set.of())
                .contains(target);
    }
}
