package com.nexus.user.domain.model;

import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReputationHistory {
    private UUID id;
    private UUID userId;
    private UUID adjustedBy;
    private Integer deltaScore;
    private Integer previousScore;
    private Integer newScore;
    private String reason;
    private Instant createdAt;
}
