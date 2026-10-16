package com.nexus.catalog.infrastructure.persistence;

import java.util.UUID;

/** Projection returned by the public descendant traversal CTE. */
public interface CategoryTraversalRow {

    UUID getCategoryId();

    boolean isCycleDetected();
}
