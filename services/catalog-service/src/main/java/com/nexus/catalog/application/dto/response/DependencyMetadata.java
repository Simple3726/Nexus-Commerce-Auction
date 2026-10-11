package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record DependencyMetadata(
    String status,
    String source,
    @JsonProperty("observed_at") Instant observedAt,
    String reason
) {
    public DependencyMetadata(String status, String source, Instant observedAt) {
        this(status, source, observedAt, null);
    }
}
