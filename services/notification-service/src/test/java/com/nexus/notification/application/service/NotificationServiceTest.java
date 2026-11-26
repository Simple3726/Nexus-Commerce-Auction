package com.nexus.notification.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.application.dto.NotificationResponse;
import com.nexus.notification.application.dto.UnreadCountResponse;
import com.nexus.notification.domain.exception.NotificationErrorCode;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.NotificationType;
import com.nexus.notification.domain.repository.NotificationRepository;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;

    private NotificationServiceImpl notificationService;

    private UUID userId;
    private UUID notificationId;

    @BeforeEach
    void setUp() {
        notificationService = new NotificationServiceImpl(notificationRepository);
        userId = UUID.randomUUID();
        notificationId = UUID.randomUUID();
    }

    @Test
    void getNotifications_shouldReturnMappedList() {
        Notification n = Notification.builder()
                .id(notificationId)
                .userId(userId)
                .type(NotificationType.OUTBID)
                .title("Outbid")
                .content("Content")
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        when(notificationRepository.findByUserId(userId, 0, 10)).thenReturn(List.of(n));

        List<NotificationResponse> result = notificationService.getNotifications(userId, 0, 10);
        assertEquals(1, result.size());
        assertEquals(notificationId, result.get(0).getId());
        assertEquals("OUTBID", result.get(0).getType());
    }

    @Test
    void getUnreadCount_shouldReturnCount() {
        when(notificationRepository.countUnreadByUserId(userId)).thenReturn(5L);

        UnreadCountResponse response = notificationService.getUnreadCount(userId);
        assertEquals(5L, response.getUnreadCount());
    }

    @Test
    void markAsRead_whenOwnedByUser_shouldSucceed() {
        Notification n = Notification.builder()
                .id(notificationId)
                .userId(userId)
                .type(NotificationType.OUTBID)
                .title("Outbid")
                .isRead(false)
                .build();

        when(notificationRepository.findById(notificationId)).thenReturn(Optional.of(n));
        when(notificationRepository.save(any(Notification.class))).thenAnswer(invocation -> invocation.getArgument(0));

        NotificationResponse response = notificationService.markAsRead(notificationId, userId);
        assertTrue(response.isRead());
        assertNotNull(response.getReadAt());
        verify(notificationRepository).save(any(Notification.class));
    }

    @Test
    void markAsRead_whenNotOwnedByUser_shouldThrowForbidden() {
        UUID otherUser = UUID.randomUUID();
        Notification n = Notification.builder()
                .id(notificationId)
                .userId(otherUser)
                .type(NotificationType.OUTBID)
                .isRead(false)
                .build();

        when(notificationRepository.findById(notificationId)).thenReturn(Optional.of(n));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                notificationService.markAsRead(notificationId, userId)
        );

        assertEquals(NotificationErrorCode.FORBIDDEN_ACCESS, ex.getErrorCode());
    }

    @Test
    void markAsRead_whenNotFound_shouldThrowNotFound() {
        when(notificationRepository.findById(notificationId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                notificationService.markAsRead(notificationId, userId)
        );

        assertEquals(NotificationErrorCode.NOTIFICATION_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    void markAllAsRead_shouldReturnCount() {
        when(notificationRepository.markAllAsRead(userId)).thenReturn(3);

        int count = notificationService.markAllAsRead(userId);
        assertEquals(3, count);
        verify(notificationRepository).markAllAsRead(userId);
    }

    @Test
    void deleteNotification_whenOwnedByUser_shouldSucceed() {
        Notification n = Notification.builder()
                .id(notificationId)
                .userId(userId)
                .type(NotificationType.STORE_APPROVED)
                .title("Store Approved")
                .isRead(true)
                .build();

        when(notificationRepository.findById(notificationId)).thenReturn(Optional.of(n));

        notificationService.deleteNotification(notificationId, userId);
        verify(notificationRepository).deleteById(notificationId);
    }

    @Test
    void deleteNotification_whenNotOwnedByUser_shouldThrowForbidden() {
        UUID otherUser = UUID.randomUUID();
        Notification n = Notification.builder()
                .id(notificationId)
                .userId(otherUser)
                .type(NotificationType.STORE_APPROVED)
                .isRead(true)
                .build();

        when(notificationRepository.findById(notificationId)).thenReturn(Optional.of(n));

        BusinessException ex = assertThrows(BusinessException.class, () ->
                notificationService.deleteNotification(notificationId, userId)
        );

        assertEquals(NotificationErrorCode.FORBIDDEN_ACCESS, ex.getErrorCode());
    }

    @Test
    void deleteNotification_whenNotFound_shouldThrowNotFound() {
        when(notificationRepository.findById(notificationId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () ->
                notificationService.deleteNotification(notificationId, userId)
        );

        assertEquals(NotificationErrorCode.NOTIFICATION_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    void deleteAllReadNotifications_shouldReturnDeletedCount() {
        when(notificationRepository.deleteAllReadByUserId(userId)).thenReturn(5);

        int deletedCount = notificationService.deleteAllReadNotifications(userId);
        assertEquals(5, deletedCount);
        verify(notificationRepository).deleteAllReadByUserId(userId);
    }

    @Test
    void getNotifications_legacyPlaintextOtpContent_masksSixDigitOtpAtApiBoundary() {
        Notification legacyPwdReset = Notification.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type(NotificationType.PASSWORD_RESET)
                .title("Nexus Password Reset Verification Code")
                .content("Your verification OTP code for password reset is: 470293. Valid for 10 minutes.")
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification legacyWithdraw = Notification.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type(NotificationType.WITHDRAW_OTP)
                .title("Mã xác thực OTP rút tiền Ví NEXUS")
                .content("Mã OTP xác thực rút 500,000 VND là: 889900. Hiệu lực trong 5 phút.")
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        Notification normalOutbid = Notification.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .type(NotificationType.OUTBID)
                .title("Bị trả giá cao hơn")
                .content("Giá hiện tại đã lên 500000 VND.")
                .isRead(false)
                .createdAt(Instant.now())
                .build();

        when(notificationRepository.findByUserId(userId, 0, 10))
                .thenReturn(List.of(legacyPwdReset, legacyWithdraw, normalOutbid));

        List<NotificationResponse> result = notificationService.getNotifications(userId, 0, 10);

        assertEquals(3, result.size());
        assertTrue(!result.get(0).getContent().contains("470293"));
        assertTrue(result.get(0).getContent().contains("******"));
        assertTrue(!result.get(1).getContent().contains("889900"));
        assertTrue(result.get(1).getContent().contains("******"));
        // Non-OTP notifications must remain untouched
        assertEquals("Giá hiện tại đã lên 500000 VND.", result.get(2).getContent());
    }
}
