package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.dto.response.ProductHideStateResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaEntity;
import com.nexus.catalog.infrastructure.persistence.ProductHideStateJpaRepository;
import com.nexus.catalog.infrastructure.persistence.ProductJpaRepository;
import com.nexus.common.exception.BusinessException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Serializes Product-specific Hide state transitions. The Product row is
 * locked before checking the state row, including for the first Hide when no
 * state row exists yet. V7's trigger appends the matching audit row in the
 * same transaction.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProductModerationServiceImpl implements ProductModerationService {

    private final ProductJpaRepository productRepository;
    private final ProductHideStateJpaRepository hideStateRepository;

    @Override
    @Transactional
    public ProductHideStateResponse hideProduct(CategoryManagementActor actor, ProductHideCommand command) {
        UUID actorId = requireAdmin(actor);
        UUID productId = requireProductId(command);
        String reason = requireReason(command);

        productRepository.findByIdForModerationUpdate(productId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
        ProductHideStateJpaEntity state = hideStateRepository.findByProductIdForUpdate(productId).orElse(null);
        if (state != null && state.isHidden()) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_HIDE_CONFLICT);
        }

        if (state == null) {
            state = ProductHideStateJpaEntity.hidden(productId, actorId, reason);
        } else {
            state.hide(actorId, reason);
        }
        return toResponse(hideStateRepository.saveAndFlush(state));
    }

    @Override
    @Transactional
    public ProductHideStateResponse unhideProduct(CategoryManagementActor actor, ProductHideCommand command) {
        UUID actorId = requireAdmin(actor);
        UUID productId = requireProductId(command);
        String reason = requireReason(command);

        productRepository.findByIdForModerationUpdate(productId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));
        ProductHideStateJpaEntity state = hideStateRepository.findByProductIdForUpdate(productId)
                .orElseThrow(() -> new BusinessException(CatalogErrorCode.PRODUCT_HIDE_CONFLICT));
        if (!state.isHidden()) {
            throw new BusinessException(CatalogErrorCode.PRODUCT_HIDE_CONFLICT);
        }

        state.unhide(actorId, reason);
        return toResponse(hideStateRepository.saveAndFlush(state));
    }

    private UUID requireAdmin(CategoryManagementActor actor) {
        if (actor == null || actor.userId() == null || actor.role() == null) {
            throw new BusinessException(CatalogErrorCode.UNAUTHENTICATED_PRODUCT_MODERATION_ACCESS);
        }
        if (actor.role() != CatalogActorRole.ADMIN) {
            throw new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_MODERATION_ACCESS);
        }
        return actor.userId();
    }

    private UUID requireProductId(ProductHideCommand command) {
        if (command == null || command.productId() == null) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "productId is required");
        }
        return command.productId();
    }

    private String requireReason(ProductHideCommand command) {
        if (command == null || command.reason() == null || command.reason().isBlank()) {
            throw new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Hide reason is required");
        }
        return command.reason().trim();
    }

    private ProductHideStateResponse toResponse(ProductHideStateJpaEntity state) {
        return new ProductHideStateResponse(
                state.getProductId(),
                state.isHidden(),
                state.getHiddenBy(),
                state.getHiddenAt(),
                state.getHideReason(),
                state.getUnhiddenBy(),
                state.getUnhiddenAt(),
                state.getUnhideReason(),
                state.getVersion());
    }
}
