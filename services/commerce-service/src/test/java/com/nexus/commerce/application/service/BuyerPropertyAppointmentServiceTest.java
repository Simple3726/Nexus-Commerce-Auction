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
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyAppointmentSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyViewingSlotSpringDataRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BuyerPropertyAppointmentServiceTest {

    private static final UUID BUYER_A = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID BUYER_B = UUID.fromString("22222222-2222-4222-8222-222222222222");
    private static final UUID AGENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
    private static final String PROP_ID = "prop-101";
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Mock
    private RePropertyAppointmentSpringDataRepository appointmentRepository;

    @Mock
    private RePropertyViewingSlotSpringDataRepository viewingSlotRepository;

    @Mock
    private CatalogClientPort catalogClientPort;

    private Clock fixedClock;
    private BuyerPropertyAppointmentServiceImpl appointmentService;

    private LocalDate todayDate;
    private LocalDate futureDate;
    private LocalDate secondFutureDate;
    private CatalogPropertyDetails activeProperty;

    @BeforeEach
    void setUp() {
        // Fixed clock at 2026-11-05 11:00:00+07:00 (Asia/Ho_Chi_Minh)
        ZonedDateTime fixedNow = ZonedDateTime.of(2026, 11, 5, 11, 0, 0, 0, VN_ZONE);
        fixedClock = Clock.fixed(fixedNow.toInstant(), VN_ZONE);

        appointmentService = new BuyerPropertyAppointmentServiceImpl(
                appointmentRepository,
                viewingSlotRepository,
                catalogClientPort,
                fixedClock
        );

        todayDate = LocalDate.now(fixedClock);
        futureDate = todayDate.plusDays(5);
        secondFutureDate = todayDate.plusDays(7);

        activeProperty = new CatalogPropertyDetails(
                PROP_ID,
                "Căn hộ 2PN Vinhomes",
                new BigDecimal("4500000000"),
                "Q.9, TP.HCM",
                2,
                2,
                "68m2",
                "ACTIVE",
                true,
                AGENT_ID,
                "Trần Minh",
                "0909123456",
                List.of("09:00-10:00", "10:30-11:30", "14:00-15:00", "15:00-16:00")
        );

        lenient().when(viewingSlotRepository.findByPropertyIdAndIsActiveTrueOrderByStartTimeAsc(any()))
                .thenReturn(List.of());
    }

    @Test
    @DisplayName("GET appointments: returns buyer's own appointments with status filter and pagination")
    void getAppointments_SuccessWithStatusFilter() {
        RePropertyAppointmentJpaEntity entity = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-201")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .agentId(AGENT_ID)
                .agentName("Trần Minh")
                .agentPhone("0909123456")
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .status("CONFIRMED")
                .createdAt(Instant.now(fixedClock))
                .updatedAt(Instant.now(fixedClock))
                .build();

        when(appointmentRepository.findByBuyerIdAndStatusIgnoreCaseOrderByScheduledDateDescCreatedAtDesc(
                eq(BUYER_A), eq("CONFIRMED"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(entity)));

        PropertyAppointmentListResponse result =
                appointmentService.getAppointments(BUYER_A, "CONFIRMED", 1, 10);

        assertThat(result.getItems()).hasSize(1);
        PropertyAppointmentItemResponse item = result.getItems().getFirst();
        assertThat(item.getAppointmentId()).isEqualTo("apt-201");
        assertThat(item.getProperty().getId()).isEqualTo(PROP_ID);
        assertThat(item.getProperty().getTitle()).isEqualTo("Căn hộ 2PN Vinhomes");
        assertThat(item.getAgent().getName()).isEqualTo("Trần Minh");
        assertThat(item.getAgent().getPhone()).isEqualTo("0909123456");
        assertThat(item.getScheduledDate()).isEqualTo(futureDate.toString());
        assertThat(item.getTimeSlot()).isEqualTo("09:00-10:00");
        assertThat(item.getVisitType()).isEqualTo("IN_PERSON");
        assertThat(item.getStatus()).isEqualTo("CONFIRMED");
        assertThat(result.getPagination().getPage()).isEqualTo(1);
        assertThat(result.getPagination().getLimit()).isEqualTo(10);
        assertThat(result.getPagination().getTotal()).isEqualTo(1L);
        assertThat(result.getPagination().getTotalElements()).isEqualTo(1L);
        assertThat(result.getPagination().getTotalPages()).isEqualTo(1);
    }

    @Test
    @DisplayName("GET appointments: when Catalog has no agentName/agentPhone, returns null fields without fake data")
    void getAppointments_NullAgentFields_DoesNotFabricateAgentData() {
        RePropertyAppointmentJpaEntity entity = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-205")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .agentId(AGENT_ID)
                .agentName(null)
                .agentPhone(null)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .status("PENDING")
                .createdAt(Instant.now(fixedClock))
                .updatedAt(Instant.now(fixedClock))
                .build();

        when(appointmentRepository.findByBuyerIdOrderByScheduledDateDescCreatedAtDesc(
                eq(BUYER_A), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(entity)));

        PropertyAppointmentListResponse result =
                appointmentService.getAppointments(BUYER_A, null, 1, 10);

        assertThat(result.getItems()).hasSize(1);
        assertThat(result.getItems().getFirst().getAgent()).isNotNull();
        assertThat(result.getItems().getFirst().getAgent().getName()).isNull();
        assertThat(result.getItems().getFirst().getAgent().getPhone()).isNull();
        assertThat(result.getPagination().getTotal()).isEqualTo(1L);
    }

    @Test
    @DisplayName("GET available-slots: marks booked slots false and ignores CANCELLED appointments")
    void getAvailableSlots_MarksBookedSlotsUnavailable() {
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);

        RePropertyAppointmentJpaEntity bookedSlot = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-201")
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("10:30-11:30")
                .status("PENDING")
                .build();

        when(appointmentRepository.findByPropertyIdAndScheduledDateAndStatusNotIgnoreCase(
                PROP_ID, futureDate, "CANCELLED"))
                .thenReturn(List.of(bookedSlot));

        AvailableSlotsResponse response =
                appointmentService.getAvailableSlots(BUYER_A, PROP_ID, futureDate.toString());

        assertThat(response.getPropertyId()).isEqualTo(PROP_ID);
        assertThat(response.getDate()).isEqualTo(futureDate.toString());
        assertThat(response.getSlots()).hasSize(4);
        assertThat(response.getSlots().get(0).getTimeSlot()).isEqualTo("09:00-10:00");
        assertThat(response.getSlots().get(0).isAvailable()).isTrue();
        assertThat(response.getSlots().get(1).getTimeSlot()).isEqualTo("10:30-11:30");
        assertThat(response.getSlots().get(1).isAvailable()).isFalse();
        assertThat(response.getSlots().get(2).getTimeSlot()).isEqualTo("14:00-15:00");
        assertThat(response.getSlots().get(2).isAvailable()).isTrue();
    }

    @Test
    @DisplayName("GET available-slots & POST on today: marks already-started slots false and rejects booking started slot")
    void sameDayStartedSlots_MarkedUnavailableAndRejectedOnBooking() {
        // Clock is fixed at 11:00 AM today: 09:00-10:00 and 10:30-11:30 have already started, 14:00-15:00 is in the future
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.findByPropertyIdAndScheduledDateAndStatusNotIgnoreCase(
                PROP_ID, todayDate, "CANCELLED")).thenReturn(List.of());

        AvailableSlotsResponse response =
                appointmentService.getAvailableSlots(BUYER_A, PROP_ID, todayDate.toString());

        assertThat(response.getSlots().get(0).getTimeSlot()).isEqualTo("09:00-10:00");
        assertThat(response.getSlots().get(0).isAvailable()).isFalse();
        assertThat(response.getSlots().get(1).getTimeSlot()).isEqualTo("10:30-11:30");
        assertThat(response.getSlots().get(1).isAvailable()).isFalse();
        assertThat(response.getSlots().get(2).getTimeSlot()).isEqualTo("14:00-15:00");
        assertThat(response.getSlots().get(2).isAvailable()).isTrue();

        CreateAppointmentRequest startedSlotReq = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(todayDate.toString())
                .timeSlot("10:30-11:30")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> appointmentService.createAppointment(BUYER_A, startedSlotReq))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST));
    }

    @Test
    @DisplayName("GET available-slots: rejects past dates with 400 COM_INVALID_REQUEST")
    void getAvailableSlots_PastDate_ThrowsBadRequest() {
        String pastDate = todayDate.minusDays(1).toString();

        assertThatThrownBy(() -> appointmentService.getAvailableSlots(BUYER_A, PROP_ID, pastDate))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST));
    }

    @Test
    @DisplayName("GET available-slots: throws RE_APPOINTMENT_SLOTS_NOT_CONFIGURED when property has no slot configuration")
    void getAvailableSlots_UnconfiguredSlots_ThrowsErrorInsteadOfHardcoding() {
        CatalogPropertyDetails propertyWithoutSlots = new CatalogPropertyDetails(
                PROP_ID, "Căn hộ 2PN Vinhomes", new BigDecimal("4500000000"),
                "Q.9", 2, 2, "68m2", "ACTIVE", true
        );
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(propertyWithoutSlots);

        assertThatThrownBy(() -> appointmentService.getAvailableSlots(BUYER_A, PROP_ID, futureDate.toString()))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_APPOINTMENT_SLOTS_NOT_CONFIGURED));
    }

    @Test
    @DisplayName("POST createAppointment: books slot with status PENDING and snapshots property/agent")
    void createAppointment_Success() {
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                PROP_ID, futureDate, "09:00-10:00", "CANCELLED")).thenReturn(false);
        when(appointmentRepository.saveAndFlush(any(RePropertyAppointmentJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .note("Xem hướng ban công")
                .build();

        CreateAppointmentResponse response = appointmentService.createAppointment(BUYER_A, request);

        assertThat(response.getAppointmentId()).matches("^apt-[0-9a-f-]{36}$");
        assertThat(response.getStatus()).isEqualTo("PENDING");
        assertThat(response.getScheduledDate()).isEqualTo(futureDate.toString());
        assertThat(response.getTimeSlot()).isEqualTo("09:00-10:00");
        assertThat(response.getVisitType()).isEqualTo("IN_PERSON");
    }

    @Test
    @DisplayName("POST createAppointment: throws 404 when property does not exist in Catalog")
    void createAppointment_PropertyNotFound_Throws404() {
        when(catalogClientPort.getPropertyDetails("prop-999"))
                .thenThrow(new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND));

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId("prop-999")
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> appointmentService.createAppointment(BUYER_A, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_PROPERTY_NOT_FOUND));
    }

    @Test
    @DisplayName("POST createAppointment: throws 409 when slot is already occupied")
    void createAppointment_SlotAlreadyOccupied_Throws409() {
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                PROP_ID, futureDate, "09:00-10:00", "CANCELLED")).thenReturn(true);

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> appointmentService.createAppointment(BUYER_A, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE));

        verify(appointmentRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("POST createAppointment: translates concurrent DataIntegrityViolationException to 409 RE_APPOINTMENT_SLOT_UNAVAILABLE")
    void createAppointment_ConcurrentBooking_Throws409() {
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                PROP_ID, futureDate, "09:00-10:00", "CANCELLED")).thenReturn(false);
        when(appointmentRepository.saveAndFlush(any()))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint uq_re_appointment_active_slot"));

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> appointmentService.createAppointment(BUYER_A, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE));
    }

    @Test
    @DisplayName("PATCH rescheduleAppointment: updates slot and sets status RESCHEDULED")
    void rescheduleAppointment_Success() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .propertyTitle("Căn hộ 2PN Vinhomes")
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .status("PENDING")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                PROP_ID, secondFutureDate, "15:00-16:00", "CANCELLED")).thenReturn(false);
        when(appointmentRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .reason("Đổi lịch công tác")
                .build();

        RescheduleAppointmentResponse response =
                appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request);

        assertThat(response.getAppointmentId()).isEqualTo("apt-202");
        assertThat(response.getStatus()).isEqualTo("RESCHEDULED");
        assertThat(response.getScheduledDate()).isEqualTo(secondFutureDate.toString());
        assertThat(response.getTimeSlot()).isEqualTo("15:00-16:00");
        assertThat(existing.getRescheduleReason()).isEqualTo("Đổi lịch công tác");
        assertThat(existing.getRescheduledAt()).isNotNull();
    }

    @Test
    @DisplayName("PATCH rescheduleAppointment: rejects rescheduling another buyer's appointment with 403")
    void rescheduleAppointment_WrongBuyer_Throws403() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_B)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("PENDING")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_FORBIDDEN_ACCESS));
    }

    @Test
    @DisplayName("PATCH rescheduleAppointment: rejects rescheduling CANCELLED appointment with 400")
    void rescheduleAppointment_CancelledAppointment_Throws400() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("CANCELLED")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_APPOINTMENT_INVALID_STATE));
    }

    @Test
    @DisplayName("PATCH cancelAppointment: soft-cancels appointment and records cancelReason and cancelledAt")
    void cancelAppointment_Success() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("CONFIRMED")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(appointmentRepository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));

        CancelAppointmentRequest request = CancelAppointmentRequest.builder()
                .cancelReason("Đã tìm được căn khác phù hợp hơn")
                .build();

        CancelAppointmentResponse response =
                appointmentService.cancelAppointment(BUYER_A, "apt-202", request);

        assertThat(response.getAppointmentId()).isEqualTo("apt-202");
        assertThat(response.getStatus()).isEqualTo("CANCELLED");
        assertThat(response.getCancelledAt()).isNotNull();
        assertThat(existing.getCancelReason()).isEqualTo("Đã tìm được căn khác phù hợp hơn");
        verify(appointmentRepository, never()).delete(any());
    }

    @Test
    @DisplayName("PATCH cancelAppointment: rejects cancelling another buyer's appointment with 403 and non-existent with 404")
    void cancelAppointment_OwnershipAndNotFound() {
        RePropertyAppointmentJpaEntity otherBuyerApt = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_B)
                .status("PENDING")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(otherBuyerApt));
        when(appointmentRepository.findById("apt-999")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> appointmentService.cancelAppointment(BUYER_A, "apt-202", new CancelAppointmentRequest("reason")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_FORBIDDEN_ACCESS));

        assertThatThrownBy(() -> appointmentService.cancelAppointment(BUYER_A, "apt-999", new CancelAppointmentRequest("reason")))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_APPOINTMENT_NOT_FOUND));
    }

    @Test
    @DisplayName("Issue 1: generateAppointmentId creates UUID-based ID and never calls existsById")
    void createAppointment_GeneratesUuidBasedIdWithoutExistsLoop() {
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                eq(PROP_ID), eq(futureDate), eq("09:00-10:00"), eq("CANCELLED"))).thenReturn(false);
        when(appointmentRepository.saveAndFlush(any(RePropertyAppointmentJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        CreateAppointmentResponse response = appointmentService.createAppointment(BUYER_A, request);

        assertThat(response.getAppointmentId()).matches("^apt-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
        verify(appointmentRepository, never()).existsById(any());
    }

    @Test
    @DisplayName("Issue 5: createAppointment rejects self-booking when buyerId equals sellerId with 400 RE_SELF_BOOKING_NOT_ALLOWED")
    void createAppointment_SelfBookingByOwner_Throws400() {
        CatalogPropertyDetails selfOwnedProperty = new CatalogPropertyDetails(
                PROP_ID, "Căn hộ 2PN Vinhomes", new BigDecimal("4500000000"),
                "Q.9", 2, 2, "68m2", "ACTIVE", true,
                BUYER_A, "Trần Minh", "0909123456",
                List.of("09:00-10:00")
        );
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(selfOwnedProperty);

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> appointmentService.createAppointment(BUYER_A, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_SELF_BOOKING_NOT_ALLOWED));

        verify(appointmentRepository, never()).saveAndFlush(any());
    }

    @Test
    @DisplayName("Issue 5: rescheduleAppointment rejects self-booking if buyer owns the property")
    void rescheduleAppointment_SelfBookingByOwner_Throws400() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .status("PENDING")
                .build();

        CatalogPropertyDetails selfOwnedProperty = new CatalogPropertyDetails(
                PROP_ID, "Căn hộ 2PN Vinhomes", new BigDecimal("4500000000"),
                "Q.9", 2, 2, "68m2", "ACTIVE", true,
                BUYER_A, "Trần Minh", "0909123456",
                List.of("09:00-10:00", "15:00-16:00")
        );

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(selfOwnedProperty);

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_SELF_BOOKING_NOT_ALLOWED));
    }

    @Test
    @DisplayName("Issue 2: rescheduleAppointment rejects when property status is SOLD/INACTIVE with 400 RE_PROPERTY_NOT_AVAILABLE")
    void rescheduleAppointment_PropertySoldOrInactive_Throws400() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("PENDING")
                .build();

        CatalogPropertyDetails soldProperty = new CatalogPropertyDetails(
                PROP_ID, "Căn hộ 2PN Vinhomes", new BigDecimal("4500000000"),
                "Q.9", 2, 2, "68m2", "SOLD", true,
                AGENT_ID, "Trần Minh", "0909123456",
                List.of("15:00-16:00")
        );

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(soldProperty);

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_PROPERTY_NOT_AVAILABLE));
    }

    @Test
    @DisplayName("Issue 2: rescheduleAppointment propagates 404 RE_PROPERTY_NOT_FOUND when property deleted from Catalog")
    void rescheduleAppointment_PropertyNotFoundInCatalog_Throws404() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("PENDING")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(catalogClientPort.getPropertyDetails(PROP_ID))
                .thenThrow(new BusinessException(CommerceErrorCode.RE_PROPERTY_NOT_FOUND));

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_PROPERTY_NOT_FOUND));
    }

    @Test
    @DisplayName("Issue 2: rescheduleAppointment propagates 503 CATALOG_SERVICE_UNAVAILABLE when Catalog is down")
    void rescheduleAppointment_CatalogUnavailable_Throws503() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("PENDING")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(catalogClientPort.getPropertyDetails(PROP_ID))
                .thenThrow(new BusinessException(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE));

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.CATALOG_SERVICE_UNAVAILABLE));
    }

    @Test
    @DisplayName("Issue 2: rescheduleAppointment checks appointment ownership BEFORE checking Catalog")
    void rescheduleAppointment_WrongBuyer_ChecksOwnershipBeforeCatalog() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_B)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("PENDING")
                .build();

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_FORBIDDEN_ACCESS));

        verify(catalogClientPort, never()).getPropertyDetails(any());
    }

    @Test
    @DisplayName("Issue 7: rescheduleAppointment throws RE_APPOINTMENT_SLOTS_NOT_CONFIGURED fail-closed when no slots exist")
    void rescheduleAppointment_NoSlotsConfiguredAnywhere_ThrowsSlotsNotConfigured() {
        RePropertyAppointmentJpaEntity existing = RePropertyAppointmentJpaEntity.builder()
                .appointmentId("apt-202")
                .buyerId(BUYER_A)
                .propertyId(PROP_ID)
                .scheduledDate(futureDate)
                .timeSlot("09:00-10:00")
                .status("PENDING")
                .build();

        CatalogPropertyDetails propertyWithEmptySlots = new CatalogPropertyDetails(
                PROP_ID, "Căn hộ 2PN Vinhomes", new BigDecimal("4500000000"),
                "Q.9", 2, 2, "68m2", "ACTIVE", true,
                AGENT_ID, "Trần Minh", "0909123456",
                List.of()
        );

        when(appointmentRepository.findById("apt-202")).thenReturn(Optional.of(existing));
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(propertyWithEmptySlots);

        RescheduleAppointmentRequest request = RescheduleAppointmentRequest.builder()
                .scheduledDate(secondFutureDate.toString())
                .timeSlot("15:00-16:00")
                .build();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(BUYER_A, "apt-202", request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_APPOINTMENT_SLOTS_NOT_CONFIGURED));
    }

    @Test
    @DisplayName("Issue 4: lead-time enforcement of 120 minutes with exact boundary, under boundary, and midnight crossover")
    void leadTimeEnforcement_120Minutes_BoundaryAndMidnightCrossover() {
        // Test 1: Exact boundary at now + 120m is ALLOWED
        // Clock at 11:00:00, slot starts at 13:00 (exact +120m)
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(new CatalogPropertyDetails(
                PROP_ID, "Title", new BigDecimal("100"), "Address", 1, 1, "50m2", "ACTIVE", true,
                AGENT_ID, "Name", "Phone", List.of("13:00-14:00")
        ));
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                eq(PROP_ID), eq(todayDate), eq("13:00-14:00"), eq("CANCELLED"))).thenReturn(false);
        when(appointmentRepository.saveAndFlush(any(RePropertyAppointmentJpaEntity.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        CreateAppointmentRequest exactBoundaryReq = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(todayDate.toString())
                .timeSlot("13:00-14:00")
                .visitType("IN_PERSON")
                .build();

        CreateAppointmentResponse exactRes = appointmentService.createAppointment(BUYER_A, exactBoundaryReq);
        assertThat(exactRes.getTimeSlot()).isEqualTo("13:00-14:00");

        // Test 2: 1 second under lead time (119m 59s) is REJECTED
        ZonedDateTime clock110001 = ZonedDateTime.of(2026, 11, 5, 11, 0, 1, 0, VN_ZONE);
        BuyerPropertyAppointmentServiceImpl service110001 = new BuyerPropertyAppointmentServiceImpl(
                appointmentRepository, viewingSlotRepository, catalogClientPort,
                Clock.fixed(clock110001.toInstant(), VN_ZONE)
        );

        assertThatThrownBy(() -> service110001.createAppointment(BUYER_A, exactBoundaryReq))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST));

        // Test 3: Midnight crossover
        // Current time: 2026-11-05 23:30:00 (Day 1)
        // Tomorrow: 2026-11-06 (Day 2)
        // Earliest allowed slot start: 2026-11-06 01:30:00
        ZonedDateTime clock2330 = ZonedDateTime.of(2026, 11, 5, 23, 30, 0, 0, VN_ZONE);
        BuyerPropertyAppointmentServiceImpl serviceMidnight = new BuyerPropertyAppointmentServiceImpl(
                appointmentRepository, viewingSlotRepository, catalogClientPort,
                Clock.fixed(clock2330.toInstant(), VN_ZONE)
        );

        CatalogPropertyDetails midnightProperty = new CatalogPropertyDetails(
                PROP_ID, "Title", new BigDecimal("100"), "Address", 1, 1, "50m2", "ACTIVE", true,
                AGENT_ID, "Name", "Phone", List.of("00:30-01:30", "01:30-02:30")
        );
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(midnightProperty);

        LocalDate tomorrow = LocalDate.of(2026, 11, 6);

        // 00:30 tomorrow is only 60 minutes away -> MUST BE REJECTED
        CreateAppointmentRequest req60MinTomorrow = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(tomorrow.toString())
                .timeSlot("00:30-01:30")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> serviceMidnight.createAppointment(BUYER_A, req60MinTomorrow))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.COM_INVALID_REQUEST));

        // 01:30 tomorrow is exactly 120 minutes away -> MUST BE ALLOWED
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                eq(PROP_ID), eq(tomorrow), eq("01:30-02:30"), eq("CANCELLED"))).thenReturn(false);

        CreateAppointmentRequest req120MinTomorrow = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(tomorrow.toString())
                .timeSlot("01:30-02:30")
                .visitType("IN_PERSON")
                .build();

        CreateAppointmentResponse midnightRes = serviceMidnight.createAppointment(BUYER_A, req120MinTomorrow);
        assertThat(midnightRes.getTimeSlot()).isEqualTo("01:30-02:30");
    }

    @Test
    @DisplayName("Issue 1: Primary key collision translates to 500 INTERNAL_ERROR instead of 409")
    void createAppointment_PrimaryKeyCollision_ThrowsInternalError() {
        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(activeProperty);
        when(appointmentRepository.existsByPropertyIdAndScheduledDateAndTimeSlotAndStatusNotIgnoreCase(
                PROP_ID, futureDate, "09:00-10:00", "CANCELLED")).thenReturn(false);
        when(appointmentRepository.saveAndFlush(any()))
                .thenThrow(new DataIntegrityViolationException("duplicate key value violates unique constraint re_property_appointment_pkey"));

        CreateAppointmentRequest request = CreateAppointmentRequest.builder()
                .propertyId(PROP_ID)
                .scheduledDate(futureDate.toString())
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        assertThatThrownBy(() -> appointmentService.createAppointment(BUYER_A, request))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.INTERNAL_ERROR));
    }
}
