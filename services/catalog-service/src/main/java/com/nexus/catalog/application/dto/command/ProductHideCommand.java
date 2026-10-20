package com.nexus.catalog.application.dto.command;

import java.util.UUID;

/** Command shared by the internal Hide and Unhide moderation transitions. */
public record ProductHideCommand(
        UUID productId,
        String reason
) {
}
