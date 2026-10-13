package com.nexus.user.domain.model;

import lombok.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Role {
    private UUID id;
    private String name;
    private String roleCode;
    private String description;
    private List<String> permissions;
    private Instant createdAt;
    private Instant updatedAt;
}
