package com.nexus.notification.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.notification.application.dto.NotificationPreferenceResponse;
import com.nexus.notification.application.dto.UpdatePreferenceRequest;
import com.nexus.notification.application.port.PreferenceUseCase;
import com.nexus.notification.domain.exception.NotificationErrorCode;
import com.nexus.notification.domain.model.NotificationPreference;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PreferenceServiceImpl implements PreferenceUseCase {

    private static final Set<String> MANDATORY_TYPES = Set.of(
            "ORDER_CREATED", "ORDER_PAID", "ORDER_CANCELLED", "PASSWORD_RESET", "PASSWORD_CHANGED"
    );

    private static final List<String> DEFAULT_TYPES = List.of(
            "OUTBID", "AUCTION_WON", "AUCTION_CANCELLED", "ORDER_PAID", "WELCOME", "REPUTATION_PENALTY"
    );

    private final NotificationPreferenceRepository preferenceRepository;

    public PreferenceServiceImpl(NotificationPreferenceRepository preferenceRepository) {
        this.preferenceRepository = preferenceRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<NotificationPreferenceResponse> getPreferences(UUID userId) {
        List<NotificationPreference> existing = preferenceRepository.findByUserId(userId);
        if (existing.isEmpty()) {
            return DEFAULT_TYPES.stream()
                    .map(type -> NotificationPreferenceResponse.from(NotificationPreference.defaultFor(userId, type)))
                    .toList();
        }

        // Return existing and fill missing defaults
        List<NotificationPreferenceResponse> responses = new ArrayList<>(
                existing.stream().map(NotificationPreferenceResponse::from).toList()
        );

        Set<String> existingTypes = existing.stream()
                .map(NotificationPreference::getNotificationType)
                .collect(java.util.stream.Collectors.toSet());

        for (String type : DEFAULT_TYPES) {
            if (!existingTypes.contains(type)) {
                responses.add(NotificationPreferenceResponse.from(NotificationPreference.defaultFor(userId, type)));
            }
        }

        return responses;
    }

    @Override
    @Transactional
    public NotificationPreferenceResponse updatePreference(UUID userId, UpdatePreferenceRequest request) {
        String type = request.getNotificationType().toUpperCase();

        // Enforce SRS 2.7: Mandatory notifications cannot have all channels turned off
        if (MANDATORY_TYPES.contains(type)) {
            boolean email = request.getEmailEnabled() != null ? request.getEmailEnabled() : true;
            boolean inApp = request.getInAppEnabled() != null ? request.getInAppEnabled() : true;
            boolean push = request.getPushEnabled() != null ? request.getPushEnabled() : true;

            if (!email && !inApp && !push) {
                throw new BusinessException(NotificationErrorCode.MANDATORY_CHANNEL_REQUIRED);
            }
        }

        NotificationPreference preference = preferenceRepository.findByUserIdAndNotificationType(userId, type)
                .orElse(NotificationPreference.defaultFor(userId, type));

        if (request.getEmailEnabled() != null) {
            preference.setEmailEnabled(request.getEmailEnabled());
        }
        if (request.getPushEnabled() != null) {
            preference.setPushEnabled(request.getPushEnabled());
        }
        if (request.getInAppEnabled() != null) {
            preference.setInAppEnabled(request.getInAppEnabled());
        }
        preference.setUpdatedAt(Instant.now());

        NotificationPreference saved = preferenceRepository.save(preference);
        return NotificationPreferenceResponse.from(saved);
    }
}
