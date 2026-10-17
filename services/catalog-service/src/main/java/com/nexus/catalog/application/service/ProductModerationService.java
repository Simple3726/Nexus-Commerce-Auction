package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.dto.response.ProductHideStateResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;

/**
 * Internal Product moderation commands. REST exposure is intentionally left
 * for a separately reviewed API contract.
 */
public interface ProductModerationService {

    ProductHideStateResponse hideProduct(CategoryManagementActor actor, ProductHideCommand command);

    ProductHideStateResponse unhideProduct(CategoryManagementActor actor, ProductHideCommand command);
}
