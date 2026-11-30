package com.nexus.user.application.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.request.AuctionIncidentRequest;
import com.nexus.user.application.dto.request.CreateTicketRequest;
import com.nexus.user.application.dto.request.TicketReplyRequest;
import com.nexus.user.application.dto.response.TicketResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.SupportTicketJpaEntity;
import com.nexus.user.infrastructure.persistence.SupportTicketJpaRepository;
import com.nexus.user.infrastructure.persistence.SupportTicketMessageJpaEntity;
import com.nexus.user.infrastructure.persistence.SupportTicketMessageJpaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class SupportTicketServiceImpl implements SupportTicketService {

    private static final DateTimeFormatter TIME_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'UTC'").withZone(ZoneOffset.UTC);

    private final SupportTicketJpaRepository ticketRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired(required = false)
    private SupportTicketMessageJpaRepository messageRepository;

    @Autowired(required = false)
    private UserRepository userRepository;

    @Autowired(required = false)
    private AdminAuditLogService auditLogService;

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
    public List<TicketResponse> getMyTickets(UUID userId, String userEmail) {
        String email = userEmail;
        if ((email == null || email.isBlank()) && userId != null && userRepository != null) {
            email = userRepository.findByIdNotDeleted(userId).map(User::getEmail).orElse(null);
        }
        return ticketRepository.findByUserIdOrEmailOrderByCreatedAtDesc(userId, email)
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
        return createCustomerTicket(request.getUser() != null ? request.getUser().getId() : null, request);
    }

    @Override
    @Transactional
    public TicketResponse createCustomerTicket(UUID userId, CreateTicketRequest request) {
        String generatedNumber = "TCK-" + (1000 + (int) (Math.random() * 9000));
        return persistTicket(userId, request, generatedNumber, null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<TicketResponse> getAuctionIncidents(UUID auctionId) {
        return ticketRepository.findByAuctionIdOrderByCreatedAtDescTicketIdDesc(auctionId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public TicketResponse reportAuctionIncident(UUID adminId, UUID auctionId, AuctionIncidentRequest incident) {
        UUID ticketKey = UUID.nameUUIDFromBytes((adminId + ":" + auctionId + ":" + incident.requestId())
                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        String ticketNumber = "INC-" + ticketKey;
        ticketRepository.lockAuctionIncident(ticketNumber);
        return ticketRepository.findByTicketNumberIgnoreCase(ticketNumber)
                .map(this::toResponse)
                .orElseGet(() -> persistTicket(adminId, CreateTicketRequest.builder()
                        .subject(incident.subject())
                        .description(incident.description())
                        .category("AUCTION_" + incident.type().name())
                        .priority(incident.priority().name())
                        .referenceCode(auctionId.toString())
                        .user(CreateTicketRequest.UserInfo.builder().role("ADMIN").build())
                        .build(), ticketNumber, auctionId));
    }

    private TicketResponse persistTicket(UUID userId, CreateTicketRequest request, String generatedNumber, UUID auctionId) {

        User resolvedUser = (userId != null && userRepository != null)
                ? userRepository.findByIdNotDeleted(userId).orElse(null)
                : null;

        String userName = request.getUser() != null && request.getUser().getName() != null && !request.getUser().getName().isBlank()
                ? request.getUser().getName().trim()
                : (resolvedUser != null ? resolvedUser.getFullName() : "System Administrator");

        String userEmail = request.getUser() != null && request.getUser().getEmail() != null && !request.getUser().getEmail().isBlank()
                ? request.getUser().getEmail().trim()
                : (resolvedUser != null ? resolvedUser.getEmail() : "admin@nexus.com");

        String userPhone = request.getUser() != null && request.getUser().getPhone() != null
                ? request.getUser().getPhone().trim()
                : (resolvedUser != null ? resolvedUser.getPhone() : null);

        String userRole = request.getUser() != null && request.getUser().getRole() != null && !request.getUser().getRole().isBlank()
                ? request.getUser().getRole().trim().toUpperCase()
                : (resolvedUser != null ? resolvedUser.getRole() : "BUYER");

        String attachmentsJson = serializeAttachments(request.getAttachments());

        SupportTicketJpaEntity entity = SupportTicketJpaEntity.builder()
                .ticketNumber(generatedNumber)
                .subject(request.getSubject().trim())
                .priority(request.getPriority() != null && !request.getPriority().isBlank() ? request.getPriority().toUpperCase() : "MEDIUM")
                .category(request.getCategory() != null && !request.getCategory().isBlank() ? request.getCategory() : "GENERAL_INQUIRY")
                .assignedTo(request.getAssignedTo() != null && !request.getAssignedTo().isBlank() ? request.getAssignedTo().trim() : "Unassigned")
                .userId(userId)
                .userRole(userRole)
                .userPhone(userPhone)
                .referenceCode(request.getReferenceCode())
                .auctionId(auctionId)
                .userName(userName)
                .userEmail(userEmail)
                .description(request.getDescription() != null ? request.getDescription().trim() : "")
                .attachments(attachmentsJson)
                .status("OPEN")
                .build();

        SupportTicketJpaEntity saved = ticketRepository.save(entity);

        if (messageRepository != null && saved.getTicketId() != null
                && saved.getDescription() != null && !saved.getDescription().isBlank()) {
            SupportTicketMessageJpaEntity initialMessage = SupportTicketMessageJpaEntity.builder()
                    .ticketId(saved.getTicketId())
                    .senderId(userId)
                    .senderName(userName)
                    .senderRole(userRole)
                    .mode("PUBLIC")
                    .message(saved.getDescription())
                    .attachments(attachmentsJson)
                    .build();
            messageRepository.save(initialMessage);
        }

        if (auditLogService != null) {
            try {
                auditLogService.recordAudit(
                        "SUPPORT_TICKET_CREATED",
                        "compliance",
                        userId != null ? userId.toString() : "SYS-TICKET",
                        userName,
                        userRole,
                        "127.0.0.1",
                        "SUPPORT_TICKET",
                        saved.getTicketNumber(),
                        Map.of("ticketNumber", saved.getTicketNumber(), "subject", saved.getSubject(), "priority", saved.getPriority())
                );
            } catch (Exception ignored) {}
        }

        log.info("Created support ticket: number={}, id={}", saved.getTicketNumber(), saved.getTicketId());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse updateTicketStatus(String ticketNumber, String status) {
        SupportTicketJpaEntity entity = findEntity(ticketNumber)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_TICKET_NOT_FOUND, "Ticket not found: " + ticketNumber));

        entity.setStatus(status != null ? status.trim().toUpperCase() : "RESOLVED");
        SupportTicketJpaEntity saved = ticketRepository.save(entity);

        if (auditLogService != null) {
            try {
                auditLogService.recordAudit(
                        "SUPPORT_TICKET_STATUS_CHANGED",
                        "compliance",
                        "SYS-ADMIN",
                        "Quản trị viên hệ thống",
                        "ADMIN",
                        "127.0.0.1",
                        "SUPPORT_TICKET",
                        saved.getTicketNumber(),
                        Map.of("ticketNumber", saved.getTicketNumber(), "newStatus", saved.getStatus())
                );
            } catch (Exception ignored) {}
        }

        log.info("Updated ticket status: number={}, status={}", saved.getTicketNumber(), saved.getStatus());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse assignTicket(String ticketNumber, UUID assigneeId, String assignedTo) {
        SupportTicketJpaEntity entity = findEntity(ticketNumber)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_TICKET_NOT_FOUND, "Ticket not found: " + ticketNumber));

        if (assigneeId != null) {
            entity.setAssigneeId(assigneeId);
        }
        String cleanAssignee = (assignedTo != null && !assignedTo.isBlank()) ? assignedTo.trim() : "System Admin";
        entity.setAssignedTo(cleanAssignee);
        if ("OPEN".equalsIgnoreCase(entity.getStatus())) {
            entity.setStatus("IN_PROGRESS");
        }
        SupportTicketJpaEntity saved = ticketRepository.save(entity);

        if (auditLogService != null) {
            try {
                auditLogService.recordAudit(
                        "SUPPORT_TICKET_ASSIGNED",
                        "compliance",
                        assigneeId != null ? assigneeId.toString() : "SYS-ADMIN",
                        cleanAssignee,
                        "ADMIN",
                        "127.0.0.1",
                        "SUPPORT_TICKET",
                        saved.getTicketNumber(),
                        Map.of("ticketNumber", saved.getTicketNumber(), "assignedTo", cleanAssignee)
                );
            } catch (Exception ignored) {}
        }

        return toResponse(saved);
    }

    @Override
    @Transactional
    public TicketResponse addReply(String ticketNumber, UUID senderId, String defaultRole, TicketReplyRequest request) {
        SupportTicketJpaEntity entity = findEntity(ticketNumber)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_TICKET_NOT_FOUND, "Ticket not found: " + ticketNumber));

        String content = request.resolvedMessage();
        if (content.isBlank()) {
            throw new BusinessException(UserErrorCode.USR_VALIDATION_FAILED, "Reply message cannot be blank");
        }

        User resolvedSender = (senderId != null && userRepository != null)
                ? userRepository.findByIdNotDeleted(senderId).orElse(null)
                : null;

        String role = request.getSenderRole() != null && !request.getSenderRole().isBlank()
                ? request.getSenderRole().trim().toUpperCase()
                : (resolvedSender != null ? resolvedSender.getRole() : (defaultRole != null ? defaultRole : "ADMIN"));

        String senderName = request.getSenderName() != null && !request.getSenderName().isBlank()
                ? request.getSenderName().trim()
                : (resolvedSender != null ? resolvedSender.getFullName()
                : ("ADMIN".equalsIgnoreCase(role) ? "System Admin" : entity.getUserName()));

        String mode = (request.getMode() != null && request.getMode().toLowerCase().contains("internal"))
                ? "INTERNAL"
                : "PUBLIC";

        if (messageRepository != null && entity.getTicketId() != null) {
            SupportTicketMessageJpaEntity msg = SupportTicketMessageJpaEntity.builder()
                    .ticketId(entity.getTicketId())
                    .senderId(senderId)
                    .senderName(senderName)
                    .senderRole(role)
                    .mode(mode)
                    .message(content)
                    .attachments(serializeAttachments(request.getAttachments()))
                    .build();
            messageRepository.save(msg);
        }

        if ("PUBLIC".equals(mode) && "ADMIN".equalsIgnoreCase(role) && "OPEN".equalsIgnoreCase(entity.getStatus())) {
            entity.setStatus("IN_PROGRESS");
            ticketRepository.save(entity);
        }

        return toResponse(entity);
    }

    private Optional<SupportTicketJpaEntity> findEntity(String codeOrId) {
        if (codeOrId == null || codeOrId.isBlank()) {
            return Optional.empty();
        }
        String normalized = codeOrId.trim();
        if (normalized.startsWith("#")) {
            normalized = normalized.substring(1).trim();
        }
        if (normalized.toUpperCase().startsWith("NX-TCK-")) {
            normalized = "TCK-" + normalized.substring("NX-TCK-".length());
        }

        Optional<SupportTicketJpaEntity> byNumber = ticketRepository.findByTicketNumberIgnoreCase(normalized);
        if (byNumber.isPresent()) {
            return byNumber;
        }
        Optional<SupportTicketJpaEntity> byRaw = ticketRepository.findByTicketNumberIgnoreCase(codeOrId.trim());
        if (byRaw.isPresent()) {
            return byRaw;
        }
        try {
            UUID uuid = UUID.fromString(normalized);
            return ticketRepository.findById(uuid);
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private TicketResponse toResponse(SupportTicketJpaEntity entity) {
        List<TicketResponse.TicketMessageDto> messageDtos = new ArrayList<>();
        if (messageRepository != null && entity.getTicketId() != null) {
            List<SupportTicketMessageJpaEntity> rawMessages =
                    messageRepository.findByTicketIdOrderByCreatedAtAsc(entity.getTicketId());
            for (SupportTicketMessageJpaEntity m : rawMessages) {
                messageDtos.add(toMessageDto(m));
            }
        }

        if (messageDtos.isEmpty() && entity.getDescription() != null && !entity.getDescription().isBlank()) {
            String initials = computeInitials(entity.getUserName());
            messageDtos.add(TicketResponse.TicketMessageDto.builder()
                    .id("msg-init-" + entity.getTicketNumber())
                    .type("customer")
                    .senderId(entity.getUserId())
                    .senderName(entity.getUserName())
                    .senderRole(entity.getUserRole() != null ? entity.getUserRole() : "BUYER")
                    .mode("PUBLIC")
                    .message(entity.getDescription())
                    .text(entity.getDescription())
                    .content(List.of(entity.getDescription()))
                    .author(TicketResponse.AuthorInfo.builder()
                            .name(entity.getUserName())
                            .role(entity.getUserRole() != null ? entity.getUserRole() : "Customer")
                            .initials(initials)
                            .desk("Customer Portal")
                            .build())
                    .statusText("Submitted")
                    .timeAgo(entity.getCreatedAt() != null ? TIME_FMT.format(entity.getCreatedAt()) : "Just now")
                    .attachments(deserializeAttachments(entity.getAttachments()))
                    .createdAt(entity.getCreatedAt())
                    .build());
        }

        return TicketResponse.builder()
                .id(entity.getTicketNumber())
                .ticketNumber(entity.getTicketNumber())
                .subject(entity.getSubject())
                .priority(entity.getPriority())
                .status(entity.getStatus())
                .category(entity.getCategory())
                .assignedTo(entity.getAssignedTo() != null ? entity.getAssignedTo() : "Unassigned")
                .assigneeId(entity.getAssigneeId())
                .userId(entity.getUserId())
                .userRole(entity.getUserRole())
                .userPhone(entity.getUserPhone())
                .referenceCode(entity.getReferenceCode())
                .auctionId(entity.getAuctionId())
                .user(TicketResponse.UserInfo.builder()
                        .id(entity.getUserId())
                        .name(entity.getUserName())
                        .email(entity.getUserEmail())
                        .phone(entity.getUserPhone())
                        .role(entity.getUserRole())
                        .build())
                .description(entity.getDescription() != null ? entity.getDescription() : "")
                .attachments(deserializeAttachments(entity.getAttachments()))
                .messages(messageDtos)
                .timelineMessages(messageDtos)
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }

    private TicketResponse.TicketMessageDto toMessageDto(SupportTicketMessageJpaEntity m) {
        boolean isInternal = "INTERNAL".equalsIgnoreCase(m.getMode());
        boolean isAdmin = "ADMIN".equalsIgnoreCase(m.getSenderRole());
        String uiType = isInternal ? "internal_note" : (isAdmin ? "agent" : "customer");
        String initials = computeInitials(m.getSenderName());

        return TicketResponse.TicketMessageDto.builder()
                .id(m.getMessageId() != null ? m.getMessageId().toString() : UUID.randomUUID().toString())
                .type(uiType)
                .senderId(m.getSenderId())
                .senderName(m.getSenderName())
                .senderRole(m.getSenderRole())
                .mode(m.getMode())
                .message(m.getMessage())
                .text(m.getMessage())
                .content(List.of(m.getMessage()))
                .author(TicketResponse.AuthorInfo.builder()
                        .name(m.getSenderName())
                        .role(isInternal ? "Admin Internal Staff" : (isAdmin ? "Senior Support Officer" : m.getSenderRole()))
                        .initials(initials)
                        .desk(isAdmin ? "NEXUS Central Operations" : "Customer Portal")
                        .build())
                .badge(isInternal ? "Staff Only Note" : null)
                .statusText(isInternal ? null : "Delivered")
                .timeAgo(m.getCreatedAt() != null ? TIME_FMT.format(m.getCreatedAt()) : "Just now")
                .attachments(deserializeAttachments(m.getAttachments()))
                .createdAt(m.getCreatedAt())
                .build();
    }

    private String computeInitials(String name) {
        if (name == null || name.isBlank()) return "US";
        String[] parts = name.trim().split("\\s+");
        if (parts.length == 1) {
            return parts[0].substring(0, Math.min(2, parts[0].length())).toUpperCase();
        }
        return ("" + parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }

    private String serializeAttachments(List<Object> list) {
        if (list == null || list.isEmpty()) return "[]";
        try {
            List<String> normalized = list.stream()
                    .filter(Objects::nonNull)
                    .map(item -> {
                        if (item instanceof String s) return s;
                        if (item instanceof Map<?, ?> map && map.get("name") != null) {
                            return String.valueOf(map.get("name"));
                        }
                        return String.valueOf(item);
                    })
                    .toList();
            return objectMapper.writeValueAsString(normalized);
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
