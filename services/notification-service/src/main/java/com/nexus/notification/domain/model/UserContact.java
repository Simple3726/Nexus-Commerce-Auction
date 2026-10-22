package com.nexus.notification.domain.model;

import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserContact {
    private UUID userId;
    private String email;
    private String fullName;
    private String locale;
    private String emailStatus; // VALID, BOUNCED, COMPLAINED
    private Instant updatedAt;

    public boolean isDeliverable() {
        return "VALID".equalsIgnoreCase(this.emailStatus);
    }
}
