package com.nexus.catalog.application.port;

/**
 * Port for acquiring transaction-scoped database advisory lock to serialize
 * category hierarchy mutations across distributed service instances.
 */
public interface CategoryHierarchyLockManager {

    /**
     * Acquires an exclusive transaction-scoped advisory lock for category tree mutations.
     * The lock is automatically released by the database when the current transaction ends.
     */
    void acquireHierarchyMutationLock();
}
