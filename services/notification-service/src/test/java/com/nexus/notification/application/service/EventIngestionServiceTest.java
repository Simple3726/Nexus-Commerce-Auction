package com.nexus.notification.application.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.notification.application.dto.InternalEventRequest;
import com.nexus.notification.application.port.WebSocketPushPort;
import com.nexus.notification.domain.model.InboxEvent;
import com.nexus.notification.domain.model.Notification;
import com.nexus.notification.domain.model.UserContact;
import com.nexus.notification.domain.repository.InboxEventRepository;
import com.nexus.notification.domain.repository.NotificationPreferenceRepository;
import com.nexus.notification.domain.repository.NotificationRepository;
import com.nexus.notification.domain.repository.UserContactRepository;
import com.nexus.notification.infrastructure.persistence.repository.EventLogSpringDataRepository;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EventIngestionServiceTest {

    @Mock
    private InboxEventRepository inboxEventRepository;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private NotificationPreferenceRepository preferenceRepository;
    @Mock
    private UserContactRepository userContactRepository;
    @Mock
    private EventLogSpringDataRepository eventLogRepository;
    @Mock
    private WebSocketPushPort webSocketPushPort;

    private EventIngestionServiceImpl eventIngestionService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        eventIngestionService = new EventIngestionServiceImpl(
                inboxEventRepository,
                notificationRepository,
                preferenceRepository,
                userContactRepository,
                eventLogRepository,
                webSocketPushPort,
                objectMapper
        );
    }

    @Test
    void ingest_duplicateEvent_shouldSkipProcessing() {
        UUID eventId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.placed.v1")
                .sourceService("auction-service")
                .payload(Map.of())
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(true);

        eventIngestionService.ingest(request);

        verify(inboxEventRepository, never()).save(any());
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void ingest_bidPlaced_shouldCreateNotificationAndPushWs() {
        UUID eventId = UUID.randomUUID();
        UUID previousBidderId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("auction.bid.placed.v1")
                .sourceService("auction-service")
                .payload(Map.of(
                        "auctionId", UUID.randomUUID().toString(),
                        "bidderId", UUID.randomUUID().toString(),
                        "previousBidderId", previousBidderId.toString(),
                        "amount", 1500000
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(any(InboxEvent.class));
        verify(notificationRepository).save(any(Notification.class));
        verify(webSocketPushPort).pushToUser(eq(previousBidderId), any());
    }

    @Test
    void ingest_userRegistered_shouldSaveContactAndWelcomeNotification() {
        UUID eventId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        InternalEventRequest request = InternalEventRequest.builder()
                .eventId(eventId)
                .eventType("user.registered.v1")
                .sourceService("user-service")
                .payload(Map.of(
                        "userId", userId.toString(),
                        "email", "test@nexus.vn",
                        "fullName", "Nguyen Van A"
                ))
                .build();

        when(inboxEventRepository.existsById(eventId)).thenReturn(false);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> inv.getArgument(0));

        eventIngestionService.ingest(request);

        verify(userContactRepository).save(any(UserContact.class));
        verify(notificationRepository).save(any(Notification.class));
        verify(webSocketPushPort).pushToUser(eq(userId), any());
        verify(inboxEventRepository, org.mockito.Mockito.atLeastOnce()).save(any(InboxEvent.class));
    }
}
