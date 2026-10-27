package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.command.ProductHideCommand;
import com.nexus.catalog.application.dto.response.ProductHideStateResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;

/** Transactional Product moderation commands used by the administrator REST adapter. */
public interface ProductModerationService {

    ProductHideStateResponse hideProduct(CategoryManagementActor actor, ProductHideCommand command);

    ProductHideStateResponse unhideProduct(CategoryManagementActor actor, ProductHideCommand command);
}
