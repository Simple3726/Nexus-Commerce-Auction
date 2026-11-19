package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SubmitConciergeRequestDto;
import com.nexus.catalog.application.dto.request.UpdateConciergeRequestStatusDto;
import com.nexus.catalog.application.dto.response.ConciergeRequestResponse;
import com.nexus.catalog.application.dto.response.PageResponse;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.domain.model.ConciergeRequestStatus;
import java.util.UUID;

/**
 * Application service covering Private Concierge Request use cases ({@code API 07..12}).
 */
public interface PrivateConciergeService {

    /**
     * API 07: Submits a private consultation inquiry for a public {@code REAL_ESTATE} or
     * {@code PRIVATE_SALES} product.
     */
    ConciergeRequestResponse submitRequest(
            UUID productId,
            UUID requesterId,
            SubmitConciergeRequestDto request
    );

    /**
     * API 08: Lists private concierge inquiries created by the authenticated requester.
     */
    PageResponse<ConciergeRequestResponse> listMyRequests(
            UUID requesterId,
            ConciergeRequestStatus status,
            UUID productId,
            int page,
            int limit
    );

    /**
     * API 09: Retrieves inquiry details for the requester owner, product seller owner, or admin.
     */
    ConciergeRequestResponse getRequestDetail(
            UUID requestId,
            UUID actorId,
            CatalogActorRole role
    );

    /**
     * API 10: Cancels an open inquiry on behalf of the requester owner.
     */
    ConciergeRequestResponse cancelRequest(UUID requestId, UUID requesterId);

    /**
     * API 11: Lists concierge inquiries for a specific product for its seller owner or an admin.
     */
    PageResponse<ConciergeRequestResponse> listSellerProductRequests(
            UUID productId,
            UUID actorId,
            CatalogActorRole role,
            ConciergeRequestStatus status,
            int page,
            int limit
    );

    /**
     * API 12: Updates inquiry status (normalizing legacy {@code SCHEDULED} to canonical
     * {@link ConciergeRequestStatus#CONSULTATION_SCHEDULED}) on behalf of the seller owner or admin.
     */
    ConciergeRequestResponse updateRequestStatus(
            UUID requestId,
            UUID actorId,
            CatalogActorRole role,
            UpdateConciergeRequestStatusDto request
    );
}
