package com.nexus.user.domain.model;

import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserReview {
    private UUID id;
    private UUID reviewerId;
    private UUID targetUserId;
    private UUID transactionId;
    private String transactionType;
    private Integer score; // 1 to 5
    private String comment;
    private Instant createdAt;
}
