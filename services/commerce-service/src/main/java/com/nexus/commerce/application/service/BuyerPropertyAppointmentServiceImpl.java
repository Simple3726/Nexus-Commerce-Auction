package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.realestate.AvailableSlotsResponse;
import com.nexus.commerce.application.dto.realestate.CancelAppointmentRequest;
import com.nexus.commerce.application.dto.realestate.CancelAppointmentResponse;
import com.nexus.commerce.application.dto.realestate.CreateAppointmentRequest;
import com.nexus.commerce.application.dto.realestate.CreateAppointmentResponse;
import com.nexus.commerce.application.dto.realestate.PropertyAppointmentItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyAppointmentListResponse;
import com.nexus.commerce.application.dto.realestate.RescheduleAppointmentRequest;
import com.nexus.commerce.application.dto.realestate.RescheduleAppointmentResponse;
import com.nexus.commerce.application.port.out.CatalogClientPort;
import com.nexus.commerce.application.port.out.CatalogPropertyDetails;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyAppointmentJpaEntity;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyViewingSlotJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyAppointmentSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyViewingSlotSpringDataRepository;
import com.nexus.common.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
public class BuyerPropertyAppointmentServiceImpl implements BuyerPropertyAppointmentService {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final long DEFAULT_MIN_LEAD_TIME_MINUTES = 120L;

    private static final String STATUS_PENDING = "PENDING";
    private static final String STATUS_CONFIRMED = "CONFIRMED";
    private static final String STATUS_RESCHEDULED = "RESCHEDULED";
    private static final String STATUS_CANCELLED = "CANCELLED";
    private static final String STATUS_COMPLETED = "COMPLETED";

    private static final Set<String> VALID_STATUSES = Set.of(
            STATUS_PENDING,
            STATUS_CONFIRMED,
            STATUS_RESCHEDULED,
            STATUS_CANCELLED,
            STATUS_COMPLETED
    );

    private static final Set<String> VALID_VISIT_TYPES = Set.of(
            "IN_PERSON",
            "VIDEO_CALL",
            "VIRTUAL"
    );

    private final RePropertyAppointmentSpringDataRepository appointmentRepository;
    private final RePropertyViewingSlotSpringDataRepository viewingSlotRepository;
    private final CatalogClientPort catalogClientPort;
    private final Clock clock;
    private final long minLeadTimeMinutes;

    @Autowired
    public BuyerPropertyAppointmentServiceImpl(
            RePropertyAppointmentSpringDataRepository appointmentRepository,
            RePropertyViewingSlotSpringDataRepository viewingSlotRepository,
            CatalogClientPort catalogClientPort,
            @Value("${nexus.real-estate.appointment.min-lead-time-minutes:120}") long minLeadTimeMinutes
    ) {
        this(appointmentRepository, viewingSlotRepository, catalogClientPort, Clock.system(BUSINESS_ZONE), minLeadTimeMinutes);
    }

    BuyerPropertyAppointmentServiceImpl(
            RePropertyAppointmentSpringDataRepository appointmentRepository,
            RePropertyViewingSlotSpringDataRepository viewingSlotRepository,
            CatalogClientPort catalogClientPort,
            Clock clock
    ) {
        this(appointmentRepository, viewingSlotRepository, catalogClientPort, clock, DEFAULT_MIN_LEAD_TIME_MINUTES);
    }

    BuyerPropertyAppointmentServiceImpl(
            RePropertyAppointmentSpringDataRepository appointmentRepository,
            RePropertyViewingSlotSpringDataRepository viewingSlotRepository,
            CatalogClientPort catalogClientPort,
            Clock clock,
            long minLeadTimeMinutes
    ) {
        this.appointmentRepository = appointmentRepository;
        this.viewingSlotRepository = viewingSlotRepository;
        this.catalogClientPort = catalogClientPort;
        this.clock = clock != null ? clock : Clock.system(BUSINESS_ZONE);
        this.minLeadTimeMinutes = minLeadTimeMinutes;
    }

    @Override
    @Transactional(readOnly = true)
    public PropertyAppointmentListResponse getAppointments(UUID buyerId, String status, int page, int limit) {
        requireBuyerId(buyerId);

        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, Math.min(limit, 100));
        Pageable pageable = PageRequest.of(pageIndex, pageSize);

        Page<RePropertyAppointmentJpaEntity> resultPage;
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
            String normalizedStatus = status.trim().toUpperCase(Locale.ROOT);
            if (!VALID_STATUSES.contains(normalizedStatus)) {
                throw new BusinessException(
                        CommerceErrorCode.COM_INVALID_REQUEST,
                        "Unsupported appointment status filter: " + status
                );
            }
            resultPage = appointmentRepository.findByBuyerIdAndStatusIgnoreCaseOrderByScheduledDateDescCreatedAtDesc(
                    buyerId,
                    normalizedStatus,
                    pageable
            );
        } else {
            resultPage = appointmentRepository.findByBuyerIdOrderByScheduledDateDescCreatedAtDesc(buyerId, pageable);
        }

        List<PropertyAppointmentItemResponse> items = resultPage.getContent().stream()
                .map(this::toItemResponse)
                .toList();

        long totalElements = resultPage.getTotalElements();
        int totalPages = resultPage.getTotalPages();

        return PropertyAppointmentListResponse.builder()
                .items(items)
                .pagination(PropertyAppointmentListResponse.PaginationDto.builder()
                        .page(Math.max(1, page))
                        .limit(pageSize)
                        .total(totalElements)
                        .totalElements(totalElements)
                        .totalPages(totalPages)
                        .build())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public AvailableSlotsResponse getAvailableSlots(UUID buyerId, String propertyId, String dateStr) {
        requireBuyerId(buyerId);

        if (propertyId == null || propertyId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "propertyId is required");
        }
        String cleanPropertyId = propertyId.trim();
        LocalDate targetDate = parseAndValidateFutureOrTodayDate(dateStr);

        CatalogPropertyDetails property = requireEligibleProperty(cleanPropertyId);
        List<String> configuredSlots = resolveConfiguredSlots(cleanPropertyId, property);

        Set<String> occupiedSlots = appointmentRepository
                .findByPropertyIdAndScheduledDateAndStatusNotIgnoreCase(cleanPropertyId, targetDate, STATUS_CANCELLED)
                .stream()
                .map(RePropertyAppointmentJpaEntity::getTimeSlot)
                .collect(Collectors.toSet());

        ZonedDateTime nowZdt = ZonedDateTime.now(clock).withZoneSameInstant(BUSINESS_ZONE);

        List<AvailableSlotsResponse.SlotAvailabilityDto> slotDtos = configuredSlots.stream()
                .map(slot -> {
                    boolean notOccupied = !occupiedSlots.contains(slot);
                    boolean bookableLeadTime = isSlotBookableAtCurrentTime(targetDate, slot, nowZdt);
                    return AvailableSlotsResponse.SlotAvailabilityDto.builder()
                            .timeSlot(slot)
                            .isAvailable(notOccupied && bookableLeadTime)
                            .build();
                })
                .toList();

        return AvailableSlotsResponse.builder()
                .propertyId(cleanPropertyId)
                .date(targetDate.toString())
                .slots(slotDtos)
                .build();
    }

    @Override
    @Transactional
    public CreateAppointmentResponse createAppointment(UUID buyerId, CreateAppointmentRequest request) {
        requireBuyerId(buyerId);
        if (request == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Request body is required");
        }
        if (request.getPropertyId() == null || request.getPropertyId().isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "propertyId is required");
        }

        String cleanPropertyId = request.getPropertyId().trim();
        LocalDate scheduledDate = parseAndValidateFutureOrTodayDate(request.getScheduledDate());
        String normalizedTimeSlot = normalizeAndValidateTimeSlotFormat(request.getTimeSlot());
        validateSlotLeadTime(scheduledDate, normalizedTimeSlot);
        String normalizedVisitType = normalizeAndValidateVisitType(request.getVisitType());

        CatalogPropertyDetails property = requireEligibleProperty(cleanPropertyId);
        validateNotSelfBooking(buyerId, property);

        List<String> configuredSlots = resolveConfiguredSlots(cleanPropertyId, property);

        if (!configuredSlots.contains(normalizedTimeSlot)) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Requested timeSlot is not within configured viewing hours for property: " + cleanPropertyId
            );
        }

        if (appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                cleanPropertyId, scheduledDate, normalizedTimeSlot, STATUS_CANCELLED)) {
            throw new BusinessException(
                    CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE,
                    "Selected viewing time slot is already booked: " + normalizedTimeSlot
            );
        }

        String appointmentId = generateAppointmentId();
        String propertyTitle = (property.title() != null && !property.title().isBlank())
                ? property.title().trim()
                : cleanPropertyId;
        Instant now = Instant.now(clock);

        RePropertyAppointmentJpaEntity entity = RePropertyAppointmentJpaEntity.builder()
                .appointmentId(appointmentId)
                .buyerId(buyerId)
                .propertyId(cleanPropertyId)
                .propertyTitle(propertyTitle)
                .agentId(property.sellerId())
                .agentName(property.agentName())
                .agentPhone(property.agentPhone())
                .scheduledDate(scheduledDate)
                .timeSlot(normalizedTimeSlot)
                .visitType(normalizedVisitType)
                .note(request.getNote() != null && !request.getNote().isBlank() ? request.getNote().trim() : null)
                .status(STATUS_PENDING)
                .createdAt(now)
                .updatedAt(now)
                .build();

        try {
            RePropertyAppointmentJpaEntity saved = appointmentRepository.saveAndFlush(entity);
            log.info("Buyer {} booked appointment {} for property {} on {} {}",
                    buyerId, saved.getAppointmentId(), cleanPropertyId, scheduledDate, normalizedTimeSlot);

            return CreateAppointmentResponse.builder()
                    .appointmentId(saved.getAppointmentId())
                    .status(saved.getStatus())
                    .scheduledDate(saved.getScheduledDate().toString())
                    .timeSlot(saved.getTimeSlot())
                    .visitType(saved.getVisitType())
                    .build();
        } catch (DataIntegrityViolationException ex) {
            String msg = ex.getMessage() != null ? ex.getMessage().toLowerCase(Locale.ROOT) : "";
            if (msg.contains("re_property_appointment_pkey") || msg.contains("primary key")) {
                log.error("Appointment ID collision on PK for {}: {}", appointmentId, ex.getMessage());
                throw new BusinessException(
                        CommerceErrorCode.INTERNAL_ERROR,
                        "Failed to generate unique appointment ID, please retry"
                );
            }
            log.warn("Concurrent double-booking prevented for property {} on {} {}: {}",
                    cleanPropertyId, scheduledDate, normalizedTimeSlot, ex.getMessage());
            throw new BusinessException(
                    CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE,
                    "Selected viewing time slot is already booked: " + normalizedTimeSlot
            );
        }
    }

    @Override
    @Transactional
    public RescheduleAppointmentResponse rescheduleAppointment(
            UUID buyerId,
            String appointmentId,
            RescheduleAppointmentRequest request
    ) {
        requireBuyerId(buyerId);
        if (request == null) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "Request body is required");
        }

        RePropertyAppointmentJpaEntity appointment = requireOwnedAppointment(buyerId, appointmentId);

        if (STATUS_CANCELLED.equalsIgnoreCase(appointment.getStatus())
                || STATUS_COMPLETED.equalsIgnoreCase(appointment.getStatus())) {
            throw new BusinessException(
                    CommerceErrorCode.RE_APPOINTMENT_INVALID_STATE,
                    "Cannot reschedule an appointment in status: " + appointment.getStatus()
            );
        }

        LocalDate newDate = parseAndValidateFutureOrTodayDate(request.getScheduledDate());
        String newTimeSlot = normalizeAndValidateTimeSlotFormat(request.getTimeSlot());
        validateSlotLeadTime(newDate, newTimeSlot);

        CatalogPropertyDetails property = requireEligibleProperty(appointment.getPropertyId());
        validateNotSelfBooking(buyerId, property);

        List<String> configuredSlots = resolveConfiguredSlots(appointment.getPropertyId(), property);
        if (!configuredSlots.contains(newTimeSlot)) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Requested timeSlot is not within configured viewing hours for property: " + appointment.getPropertyId()
            );
        }

        boolean sameSlot = newDate.equals(appointment.getScheduledDate())
                && newTimeSlot.equalsIgnoreCase(appointment.getTimeSlot());

        if (!sameSlot && appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                appointment.getPropertyId(), newDate, newTimeSlot, STATUS_CANCELLED)) {
            throw new BusinessException(
                    CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE,
                    "Selected viewing time slot is already booked: " + newTimeSlot
            );
        }

        Instant now = Instant.now(clock);
        appointment.setScheduledDate(newDate);
        appointment.setTimeSlot(newTimeSlot);
        appointment.setStatus(STATUS_RESCHEDULED);
        appointment.setRescheduleReason(
                request.getReason() != null && !request.getReason().isBlank() ? request.getReason().trim() : null
        );
        appointment.setRescheduledAt(now);
        appointment.setUpdatedAt(now);

        try {
            RePropertyAppointmentJpaEntity saved = appointmentRepository.saveAndFlush(appointment);
            log.info("Buyer {} rescheduled appointment {} to {} {}",
                    buyerId, saved.getAppointmentId(), newDate, newTimeSlot);

            return RescheduleAppointmentResponse.builder()
                    .appointmentId(saved.getAppointmentId())
                    .status(saved.getStatus())
                    .scheduledDate(saved.getScheduledDate().toString())
                    .timeSlot(saved.getTimeSlot())
                    .build();
        } catch (DataIntegrityViolationException ex) {
            log.warn("Concurrent reschedule collision prevented for appointment {} on {} {}: {}",
                    appointment.getAppointmentId(), newDate, newTimeSlot, ex.getMessage());
            throw new BusinessException(
                    CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE,
                    "Selected viewing time slot is already booked: " + newTimeSlot
            );
        }
    }

    @Override
    @Transactional
    public CancelAppointmentResponse cancelAppointment(
            UUID buyerId,
            String appointmentId,
            CancelAppointmentRequest request
    ) {
        requireBuyerId(buyerId);
        RePropertyAppointmentJpaEntity appointment = requireOwnedAppointment(buyerId, appointmentId);

        if (STATUS_CANCELLED.equalsIgnoreCase(appointment.getStatus())
                || STATUS_COMPLETED.equalsIgnoreCase(appointment.getStatus())) {
            throw new BusinessException(
                    CommerceErrorCode.RE_APPOINTMENT_INVALID_STATE,
                    "Appointment cannot be cancelled in status: " + appointment.getStatus()
            );
        }

        Instant now = Instant.now(clock);
        appointment.setStatus(STATUS_CANCELLED);
        if (request != null && request.getCancelReason() != null && !request.getCancelReason().isBlank()) {
            appointment.setCancelReason(request.getCancelReason().trim());
        }
        appointment.setCancelledAt(now);
        appointment.setUpdatedAt(now);

        RePropertyAppointmentJpaEntity saved = appointmentRepository.saveAndFlush(appointment);
        log.info("Buyer {} cancelled appointment {} for property {} on {} {}",
                buyerId, saved.getAppointmentId(), saved.getPropertyId(), saved.getScheduledDate(), saved.getTimeSlot());

        return CancelAppointmentResponse.builder()
                .appointmentId(saved.getAppointmentId())
                .status(saved.getStatus())
                .cancelledAt(saved.getCancelledAt())
                .build();
    }

    private void requireBuyerId(UUID buyerId) {
        if (buyerId == null) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }
    }

    private RePropertyAppointmentJpaEntity requireOwnedAppointment(UUID buyerId, String appointmentId) {
        if (appointmentId == null || appointmentId.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "appointmentId is required");
        }
        RePropertyAppointmentJpaEntity appointment = appointmentRepository.findById(appointmentId.trim())
                .orElseThrow(() -> new BusinessException(
                        CommerceErrorCode.RE_APPOINTMENT_NOT_FOUND,
                        "Appointment not found: " + appointmentId
                ));

        if (!buyerId.equals(appointment.getBuyerId())) {
            throw new BusinessException(
                    CommerceErrorCode.RE_FORBIDDEN_ACCESS,
                    "You do not have permission to access or modify this appointment"
            );
        }
        return appointment;
    }

    private CatalogPropertyDetails requireEligibleProperty(String propertyId) {
        CatalogPropertyDetails property = catalogClientPort.getPropertyDetails(propertyId);
        if (property == null) {
            throw new BusinessException(
                    CommerceErrorCode.RE_PROPERTY_NOT_FOUND,
                    "Real estate property not found in Catalog: " + propertyId
            );
        }
        if (Boolean.FALSE.equals(property.realEstateCategory())) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Product does not belong to Real Estate category: " + propertyId
            );
        }
        if (!property.isAvailable()) {
            throw new BusinessException(
                    CommerceErrorCode.RE_PROPERTY_NOT_AVAILABLE,
                    "Property is not available for viewing appointments: " + propertyId
            );
        }
        return property;
    }

    private void validateNotSelfBooking(UUID buyerId, CatalogPropertyDetails property) {
        if (property != null && property.sellerId() != null && property.sellerId().equals(buyerId)) {
            throw new BusinessException(
                    CommerceErrorCode.RE_SELF_BOOKING_NOT_ALLOWED,
                    "You cannot book or reschedule a viewing appointment for a property you own: " + property.propertyId()
            );
        }
    }

    private List<String> resolveConfiguredSlots(String propertyId, CatalogPropertyDetails property) {
        List<RePropertyViewingSlotJpaEntity> dbSlots =
                viewingSlotRepository.findByPropertyIdAndIsActiveTrueOrderByStartTimeAsc(propertyId);
        if (dbSlots != null && !dbSlots.isEmpty()) {
            return dbSlots.stream()
                    .map(RePropertyViewingSlotJpaEntity::getTimeSlot)
                    .toList();
        }

        if (property != null && property.configuredTimeSlots() != null && !property.configuredTimeSlots().isEmpty()) {
            return property.configuredTimeSlots().stream()
                    .filter(s -> s != null && !s.isBlank())
                    .map(String::trim)
                    .toList();
        }

        throw new BusinessException(
                CommerceErrorCode.RE_APPOINTMENT_SLOTS_NOT_CONFIGURED,
                "Viewing time slots are not configured for property: " + propertyId
        );
    }

    private LocalDate parseAndValidateFutureOrTodayDate(String dateStr) {
        if (dateStr == null || dateStr.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "date is required (YYYY-MM-DD)");
        }
        final LocalDate parsed;
        try {
            parsed = LocalDate.parse(dateStr.trim());
        } catch (DateTimeParseException ex) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Invalid date format, expected YYYY-MM-DD: " + dateStr
            );
        }
        if (parsed.isBefore(LocalDate.now(clock))) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Scheduled date cannot be in the past: " + parsed
            );
        }
        return parsed;
    }

    private void validateSlotLeadTime(LocalDate scheduledDate, String normalizedTimeSlot) {
        ZonedDateTime nowZdt = ZonedDateTime.now(clock).withZoneSameInstant(BUSINESS_ZONE);
        if (!isSlotBookableAtCurrentTime(scheduledDate, normalizedTimeSlot, nowZdt)) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    String.format("Viewing time slot must be booked at least %d minutes in advance: %s %s",
                            minLeadTimeMinutes, scheduledDate, normalizedTimeSlot)
            );
        }
    }

    private boolean isSlotBookableAtCurrentTime(LocalDate scheduledDate, String timeSlot, ZonedDateTime nowInBusinessZone) {
        try {
            String[] parts = timeSlot.trim().split("-");
            if (parts.length != 2) {
                return false;
            }
            LocalTime start = LocalTime.parse(parts[0].trim());
            ZonedDateTime slotStart = ZonedDateTime.of(scheduledDate, start, BUSINESS_ZONE);
            ZonedDateTime earliestAllowed = nowInBusinessZone.plusMinutes(Math.max(0L, minLeadTimeMinutes));
            if (minLeadTimeMinutes <= 0L) {
                return slotStart.isAfter(nowInBusinessZone);
            }
            return !slotStart.isBefore(earliestAllowed);
        } catch (DateTimeParseException ex) {
            return false;
        }
    }

    private String normalizeAndValidateTimeSlotFormat(String timeSlot) {
        if (timeSlot == null || timeSlot.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "timeSlot is required");
        }
        String trimmed = timeSlot.trim();
        String[] parts = trimmed.split("-");
        if (parts.length != 2) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Invalid timeSlot format, expected HH:mm-HH:mm: " + timeSlot
            );
        }
        try {
            LocalTime start = LocalTime.parse(parts[0].trim());
            LocalTime end = LocalTime.parse(parts[1].trim());
            if (!start.isBefore(end)) {
                throw new BusinessException(
                        CommerceErrorCode.COM_INVALID_REQUEST,
                        "timeSlot start time must be before end time: " + timeSlot
                );
            }
            return String.format("%02d:%02d-%02d:%02d",
                    start.getHour(), start.getMinute(), end.getHour(), end.getMinute());
        } catch (DateTimeParseException ex) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Invalid timeSlot format, expected HH:mm-HH:mm: " + timeSlot
            );
        }
    }

    private String normalizeAndValidateVisitType(String visitType) {
        if (visitType == null || visitType.isBlank()) {
            throw new BusinessException(CommerceErrorCode.COM_INVALID_REQUEST, "visitType is required");
        }
        String normalized = visitType.trim().toUpperCase(Locale.ROOT);
        if (!VALID_VISIT_TYPES.contains(normalized)) {
            throw new BusinessException(
                    CommerceErrorCode.COM_INVALID_REQUEST,
                    "Unsupported visitType: " + visitType + " (allowed: " + VALID_VISIT_TYPES + ")"
            );
        }
        return normalized;
    }

    private PropertyAppointmentItemResponse toItemResponse(RePropertyAppointmentJpaEntity entity) {
        PropertyAppointmentItemResponse.AgentSummaryDto agentDto =
                PropertyAppointmentItemResponse.AgentSummaryDto.builder()
                        .name(entity.getAgentName())
                        .phone(entity.getAgentPhone())
                        .build();

        return PropertyAppointmentItemResponse.builder()
                .appointmentId(entity.getAppointmentId())
                .property(PropertyAppointmentItemResponse.PropertySummaryDto.builder()
                        .id(entity.getPropertyId())
                        .title(entity.getPropertyTitle())
                        .build())
                .agent(agentDto)
                .scheduledDate(entity.getScheduledDate().toString())
                .timeSlot(entity.getTimeSlot())
                .visitType(entity.getVisitType())
                .status(entity.getStatus())
                .build();
    }

    private String generateAppointmentId() {
        return "apt-" + UUID.randomUUID();
    }
}
