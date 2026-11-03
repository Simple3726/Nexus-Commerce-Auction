package com.nexus.user.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.SupportTicketJpaEntity;
import com.nexus.user.infrastructure.persistence.SupportTicketJpaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class SupportTicketServiceImpl implements SupportTicketService {

    private final SupportTicketJpaRepository ticketRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    @Transactional(readOnly = true)
    public List<TicketResponse> getAllTickets() {
        return ticketRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public TicketResponse getTicketByNumber(String ticketNumber) {
        SupportTicketJpaEntity entity = findEntity(ticketNumber)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_TICKET_NOT_FOUND, "Ticket not found: " + ticketNumber));
        return toResponse(entity);
    }

    @Override
    @Transactional
    public TicketResponse createTicket(CreateTicketRequest request) {
        String generatedNumber = "TCK-" + (1000 + (int) (Math.random() * 9000));

        String userName = request.getUser() != null && request.getUser().getName() != null
                ? request.getUser().getName().trim()
                : "System Administrator";

        String userEmail = request.getUser() != null && request.getUser().getEmail() != null
                ? request.getUser().getEmail().trim()
                : "admin@nexus.com";

        String attachmentsJson = serializeAttachments(request.getAttachments());

        SupportTicketJpaEntity entity = SupportTicketJpaEntity.builder()
                .ticketNumber(generatedNumber)
                .subject(request.getSubject().trim())
                .priority(request.getPriority() != null ? request.getPriority().toUpperCase() : "MEDIUM")
                .category(request.getCategory() != null ? request.getCategory() : "GENERAL_INQUIRY")
                .assignedTo(request.getAssignedTo() != null ? request.getAssignedTo().trim() : "Unassigned")
                .userName(userName)
                .userEmail(userEmail)
                .description(request.getDescription() != null ? request.getDescription().trim() : "")
                .attachments(attachmentsJson)
                .status("OPEN")
                .build();

        SupportTicketJpaEntity saved = ticketRepository.save(entity);
        log.info("Created support ticket: number={}, id={}", saved.getTicketNumber(), saved.getTicketId());

        return toResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse updateTicketStatus(String ticketNumber, String status) {
        SupportTicketJpaEntity entity = findEntity(ticketNumber)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_TICKET_NOT_FOUND, "Ticket not found: " + ticketNumber));

        entity.setStatus(status.toUpperCase());
        SupportTicketJpaEntity saved = ticketRepository.save(entity);
        log.info("Updated ticket status: number={}, status={}", saved.getTicketNumber(), saved.getStatus());

        return toResponse(saved);
    }

    private Optional<SupportTicketJpaEntity> findEntity(String codeOrId) {
        Optional<SupportTicketJpaEntity> byNumber = ticketRepository.findByTicketNumberIgnoreCase(codeOrId);
        if (byNumber.isPresent()) {
            return byNumber;
        }
        try {
            UUID uuid = UUID.fromString(codeOrId);
            return ticketRepository.findById(uuid);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private TicketResponse toResponse(SupportTicketJpaEntity entity) {
        return TicketResponse.builder()
                .id(entity.getTicketNumber())
                .ticketNumber(entity.getTicketNumber())
                .subject(entity.getSubject())
                .priority(entity.getPriority())
                .status(entity.getStatus())
                .category(entity.getCategory())
                .assignedTo(entity.getAssignedTo() != null ? entity.getAssignedTo() : "Unassigned")
                .user(TicketResponse.UserInfo.builder()
                        .name(entity.getUserName())
                        .email(entity.getUserEmail())
                        .build())
                .description(entity.getDescription() != null ? entity.getDescription() : "")
                .attachments(deserializeAttachments(entity.getAttachments()))
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private String serializeAttachments(List<String> list) {
        if (list == null || list.isEmpty()) return "[]";
        try {
            return objectMapper.writeValueAsString(list);
        } catch (Exception e) {
            return "[]";
        }
    }

    private List<String> deserializeAttachments(String rawJson) {
        if (rawJson == null || rawJson.isBlank() || "[]".equals(rawJson)) return Collections.emptyList();
        try {
            return objectMapper.readValue(rawJson, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }
}

