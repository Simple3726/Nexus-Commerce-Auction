package com.nexus.notification.interfaces.rest;

import com.nexus.common.security.CurrentUser;
import com.nexus.notification.application.dto.NotificationResponse;
import com.nexus.notification.application.dto.UnreadCountResponse;
import com.nexus.notification.application.port.NotificationUseCase;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications")
@Tag(name = "Notifications", description = "User In-App Notifications API")
@SecurityRequirement(name = "bearerAuth")
public class NotificationController {

    private final NotificationUseCase notificationUseCase;

    public NotificationController(NotificationUseCase notificationUseCase) {
        this.notificationUseCase = notificationUseCase;
    }

    @GetMapping
    @Operation(summary = "Get user notification history with pagination")
    public ResponseEntity<List<NotificationResponse>> getNotifications(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        UUID userId = CurrentUser.id(authentication);
        return ResponseEntity.ok(notificationUseCase.getNotifications(userId, page, size));
    }

    @GetMapping("/unread-count")
    @Operation(summary = "Get unread notification count badge")
    public ResponseEntity<UnreadCountResponse> getUnreadCount(Authentication authentication) {
        UUID userId = CurrentUser.id(authentication);
        return ResponseEntity.ok(notificationUseCase.getUnreadCount(userId));
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Mark a single notification as read")
    public ResponseEntity<NotificationResponse> markAsRead(
            @PathVariable UUID id,
            Authentication authentication
    ) {
        UUID userId = CurrentUser.id(authentication);
        return ResponseEntity.ok(notificationUseCase.markAsRead(id, userId));
    }

    @PutMapping("/read-all")
    @Operation(summary = "Mark all notifications as read")
    public ResponseEntity<Map<String, Object>> markAllAsRead(Authentication authentication) {
        UUID userId = CurrentUser.id(authentication);
        int updatedCount = notificationUseCase.markAllAsRead(userId);
        return ResponseEntity.ok(Map.of("markedCount", updatedCount));
    }

    @DeleteMapping("/read")
    @Operation(summary = "Delete all read notifications of current user")
    public ResponseEntity<Map<String, Object>> deleteAllRead(Authentication authentication) {
        UUID userId = CurrentUser.id(authentication);
        int deletedCount = notificationUseCase.deleteAllReadNotifications(userId);
        return ResponseEntity.ok(Map.of("deletedCount", deletedCount));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a single notification by id")
    public ResponseEntity<Map<String, Object>> deleteNotification(
            @PathVariable UUID id,
            Authentication authentication
    ) {
        UUID userId = CurrentUser.id(authentication);
        notificationUseCase.deleteNotification(id, userId);
        return ResponseEntity.ok(Map.of("success", true, "id", id));
    }
}
