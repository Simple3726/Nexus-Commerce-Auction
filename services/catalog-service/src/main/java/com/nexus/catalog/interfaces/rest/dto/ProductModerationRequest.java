package com.nexus.catalog.interfaces.rest.dto;

import jakarta.validation.constraints.NotBlank;

/** Reason required for an administrator Product Hide or Unhide transition. */
public record ProductModerationRequest(@NotBlank String reason) {
}
