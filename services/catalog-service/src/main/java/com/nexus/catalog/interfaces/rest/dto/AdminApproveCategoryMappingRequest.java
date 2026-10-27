package com.nexus.catalog.interfaces.rest.dto;

/**
 * Request payload for approving a category mapping request (F35).
 * Approval reason is optional.
 */
public record AdminApproveCategoryMappingRequest(
        String reason
) {
}
