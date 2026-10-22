package com.nexus.notification.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.application.dto.NotificationPreferenceResponse;
import com.nexus.notification.application.dto.UpdatePreferenceRequest;
import com.nexus.notification.domain.exception.NotificationErrorCode;
import com.nexus.notification.domain.model.NotificationPreference;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PreferenceServiceTest {

    @Mock
    private NotificationPreferenceRepository preferenceRepository;

    private PreferenceServiceImpl preferenceService;

    private UUID userId;

    @BeforeEach
    void setUp() {
        preferenceService = new PreferenceServiceImpl(preferenceRepository);
        userId = UUID.randomUUID();
    }

    @Test
    void getPreferences_whenNoneExist_shouldReturnDefaults() {
        when(preferenceRepository.findByUserId(userId)).thenReturn(List.of());

        List<NotificationPreferenceResponse> responses = preferenceService.getPreferences(userId);
        assertFalse(responses.isEmpty());
        assertTrue(responses.stream().allMatch(NotificationPreferenceResponse::isInAppEnabled));
    }

    @Test
    void updatePreference_nonMandatory_shouldAllowDisablingAll() {
        UpdatePreferenceRequest req = UpdatePreferenceRequest.builder()
                .notificationType("OUTBID")
                .emailEnabled(false)
                .pushEnabled(false)
                .inAppEnabled(false)
                .build();

        NotificationPreference existing = NotificationPreference.defaultFor(userId, "OUTBID");
        when(preferenceRepository.findByUserIdAndNotificationType(userId, "OUTBID"))
                .thenReturn(Optional.of(existing));
        when(preferenceRepository.save(any(NotificationPreference.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        NotificationPreferenceResponse resp = preferenceService.updatePreference(userId, req);
        assertFalse(resp.isEmailEnabled());
        assertFalse(resp.isPushEnabled());
        assertFalse(resp.isInAppEnabled());
        verify(preferenceRepository).save(any(NotificationPreference.class));
    }

    @Test
    void updatePreference_mandatoryType_shouldThrowWhenAllDisabled() {
        UpdatePreferenceRequest req = UpdatePreferenceRequest.builder()
                .notificationType("ORDER_PAID")
                .emailEnabled(false)
                .pushEnabled(false)
                .inAppEnabled(false)
                .build();

        BusinessException ex = assertThrows(BusinessException.class, () ->
                preferenceService.updatePreference(userId, req)
        );

        assertEquals(NotificationErrorCode.MANDATORY_CHANNEL_REQUIRED, ex.getErrorCode());
    }
}
