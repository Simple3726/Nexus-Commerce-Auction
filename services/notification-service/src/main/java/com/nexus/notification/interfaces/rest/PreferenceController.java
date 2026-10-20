package com.nexus.notification.interfaces.rest;

import com.nexus.common.security.CurrentUser;
import com.nexus.notification.application.dto.NotificationPreferenceResponse;
import com.nexus.notification.application.dto.UpdatePreferenceRequest;
import com.nexus.notification.application.port.PreferenceUseCase;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications/preferences")
@Tag(name = "Notification Preferences", description = "User Notification Preferences API")
@SecurityRequirement(name = "bearerAuth")
public class PreferenceController {

    private final PreferenceUseCase preferenceUseCase;

    public PreferenceController(PreferenceUseCase preferenceUseCase) {
        this.preferenceUseCase = preferenceUseCase;
    }

    @GetMapping
    @Operation(summary = "Get notification channel preferences for current user")
    public ResponseEntity<List<NotificationPreferenceResponse>> getPreferences(Authentication authentication) {
        UUID userId = CurrentUser.id(authentication);
        return ResponseEntity.ok(preferenceUseCase.getPreferences(userId));
    }

    @PutMapping
    @Operation(summary = "Update channel preferences for a specific notification type")
    public ResponseEntity<NotificationPreferenceResponse> updatePreference(
            Authentication authentication,
            @Valid @RequestBody UpdatePreferenceRequest request
    ) {
        UUID userId = CurrentUser.id(authentication);
        return ResponseEntity.ok(preferenceUseCase.updatePreference(userId, request));
    }
}
