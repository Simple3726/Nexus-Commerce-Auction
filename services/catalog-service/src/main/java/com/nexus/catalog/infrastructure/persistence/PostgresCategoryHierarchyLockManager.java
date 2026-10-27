package com.nexus.catalog.infrastructure.persistence;

import com.nexus.catalog.application.port.CategoryHierarchyLockManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * PostgreSQL implementation of {@link CategoryHierarchyLockManager} using
 * transaction-scoped advisory lock {@code pg_advisory_xact_lock}.
 *
 * <p>Uses namespace class 42001 and lock ID 1 to serialize tree structural mutations
 * (create global/store, move/update, and delete) within the current transaction.</p>
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class PostgresCategoryHierarchyLockManager implements CategoryHierarchyLockManager {

    public static final int CATEGORY_HIERARCHY_LOCK_CLASS = 42001;
    public static final int CATEGORY_HIERARCHY_LOCK_ID = 1;

    private static final String ACQUIRE_LOCK_SQL =
            "SELECT pg_advisory_xact_lock(" + CATEGORY_HIERARCHY_LOCK_CLASS + ", " + CATEGORY_HIERARCHY_LOCK_ID + ")";

    private final JdbcTemplate jdbcTemplate;

    @Override
    public void acquireHierarchyMutationLock() {
        log.debug("Acquiring PostgreSQL transaction advisory lock for category hierarchy ({}, {})",
                CATEGORY_HIERARCHY_LOCK_CLASS, CATEGORY_HIERARCHY_LOCK_ID);
        jdbcTemplate.execute(ACQUIRE_LOCK_SQL);
        log.debug("Acquired PostgreSQL transaction advisory lock for category hierarchy");
    }
}
