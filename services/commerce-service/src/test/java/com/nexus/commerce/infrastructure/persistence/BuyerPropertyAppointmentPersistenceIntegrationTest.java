package com.nexus.commerce.infrastructure.persistence;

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
import com.nexus.commerce.application.service.BuyerPropertyAppointmentService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.persistence.entity.RePropertyViewingSlotJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyAppointmentSpringDataRepository;
import com.nexus.commerce.infrastructure.persistence.repository.RePropertyViewingSlotSpringDataRepository;
import com.nexus.common.exception.BusinessException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;

@SpringBootTest
class BuyerPropertyAppointmentPersistenceIntegrationTest extends AbstractPostgresIntegrationTest {

    private static final UUID BUYER_A = UUID.fromString("11111111-1111-4111-8111-111111111111");
    private static final UUID BUYER_B = UUID.fromString("22222222-2222-4222-8222-222222222222");
    private static final UUID AGENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
    private static final String PROP_ID = "prop-101";

    @Autowired
    private BuyerPropertyAppointmentService appointmentService;

    @Autowired
    private RePropertyAppointmentSpringDataRepository appointmentRepository;

    @Autowired
    private RePropertyViewingSlotSpringDataRepository viewingSlotRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockBean
    private CatalogClientPort catalogClientPort;

    private LocalDate futureDate;
    private LocalDate secondFutureDate;

    @BeforeEach
    void setUp() {
        reset(catalogClientPort);
        appointmentRepository.deleteAll();
        viewingSlotRepository.deleteAll();

        futureDate = LocalDate.now().plusDays(5);
        secondFutureDate = LocalDate.now().plusDays(7);

        when(catalogClientPort.getPropertyDetails(PROP_ID)).thenReturn(new CatalogPropertyDetails(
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
                null
        ));

        viewingSlotRepository.saveAll(List.of(
                RePropertyViewingSlotJpaEntity.builder()
                        .propertyId(PROP_ID)
                        .timeSlot("09:00-10:00")
                        .startTime(LocalTime.of(9, 0))
                        .endTime(LocalTime.of(10, 0))
                        .isActive(true)
                        .createdAt(Instant.now())
                        .build(),
                RePropertyViewingSlotJpaEntity.builder()
                        .propertyId(PROP_ID)
                        .timeSlot("10:30-11:30")
                        .startTime(LocalTime.of(10, 30))
                        .endTime(LocalTime.of(11, 30))
                        .isActive(true)
                        .createdAt(Instant.now())
                        .build(),
                RePropertyViewingSlotJpaEntity.builder()
                        .propertyId(PROP_ID)
                        .timeSlot("15:00-16:00")
                        .startTime(LocalTime.of(15, 0))
                        .endTime(LocalTime.of(16, 0))
                        .isActive(true)
                        .createdAt(Instant.now())
                        .build()
        ));
    }

    @AfterEach
    void tearDown() {
        appointmentRepository.deleteAll();
        viewingSlotRepository.deleteAll();
    }

    @Test
    @DisplayName("Flyway V7 creates re_property_appointment and re_property_viewing_slot without re_property table")
    void flywayV7_SchemaVerification() {
        Integer aptTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'commerce_svc' AND table_name = 're_property_appointment'",
                Integer.class
        );
        Integer slotTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'commerce_svc' AND table_name = 're_property_viewing_slot'",
                Integer.class
        );
        Integer propTableCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'commerce_svc' AND table_name = 're_property'",
                Integer.class
        );

        assertThat(aptTableCount).isEqualTo(1);
        assertThat(slotTableCount).isEqualTo(1);
        assertThat(propTableCount).isZero();
    }

    @Test
    @DisplayName("Full lifecycle: available-slots -> book -> reschedule -> cancel -> rebook freed slot")
    void fullAppointmentLifecycle_Success() {
        // 1. Check initial available slots
        AvailableSlotsResponse initialSlots =
                appointmentService.getAvailableSlots(BUYER_A, PROP_ID, futureDate.toString());
        assertThat(initialSlots.getSlots()).hasSize(3);
        assertThat(initialSlots.getSlots()).allMatch(AvailableSlotsResponse.SlotAvailabilityDto::isAvailable);

        // 2. Book 09:00-10:00
        CreateAppointmentResponse booked = appointmentService.createAppointment(
                BUYER_A,
                CreateAppointmentRequest.builder()
                        .propertyId(PROP_ID)
                        .scheduledDate(futureDate.toString())
                        .timeSlot("09:00-10:00")
                        .visitType("IN_PERSON")
                        .note("Xem hướng ban công")
                        .build()
        );
        assertThat(booked.getStatus()).isEqualTo("PENDING");

        // Verify 09:00-10:00 is now unavailable
        AvailableSlotsResponse afterBooking =
                appointmentService.getAvailableSlots(BUYER_A, PROP_ID, futureDate.toString());
        assertThat(afterBooking.getSlots().get(0).isAvailable()).isFalse();
        assertThat(afterBooking.getSlots().get(1).isAvailable()).isTrue();

        // 3. Reschedule to secondFutureDate 15:00-16:00
        RescheduleAppointmentResponse rescheduled = appointmentService.rescheduleAppointment(
                BUYER_A,
                booked.getAppointmentId(),
                RescheduleAppointmentRequest.builder()
                        .scheduledDate(secondFutureDate.toString())
                        .timeSlot("15:00-16:00")
                        .reason("Đổi lịch công tác")
                        .build()
        );
        assertThat(rescheduled.getStatus()).isEqualTo("RESCHEDULED");

        // Old slot on futureDate is freed immediately
        AvailableSlotsResponse afterRescheduleOldDate =
                appointmentService.getAvailableSlots(BUYER_A, PROP_ID, futureDate.toString());
        assertThat(afterRescheduleOldDate.getSlots().get(0).isAvailable()).isTrue();

        // New slot on secondFutureDate is now occupied
        AvailableSlotsResponse afterRescheduleNewDate =
                appointmentService.getAvailableSlots(BUYER_A, PROP_ID, secondFutureDate.toString());
        assertThat(afterRescheduleNewDate.getSlots().get(2).isAvailable()).isFalse();

        // 4. Cancel the rescheduled appointment
        CancelAppointmentResponse cancelled = appointmentService.cancelAppointment(
                BUYER_A,
                booked.getAppointmentId(),
                CancelAppointmentRequest.builder()
                        .cancelReason("Đã tìm được căn khác phù hợp hơn")
                        .build()
        );
        assertThat(cancelled.getStatus()).isEqualTo("CANCELLED");
        assertThat(cancelled.getCancelledAt()).isNotNull();

        // Cancelled appointment still exists in DB (soft cancel) and Buyer B can now book 15:00-16:00 on secondFutureDate
        PropertyAppointmentListResponse buyerACancelledList =
                appointmentService.getAppointments(BUYER_A, "CANCELLED", 1, 10);
        assertThat(buyerACancelledList.getItems()).hasSize(1);
        assertThat(buyerACancelledList.getPagination().getTotal()).isEqualTo(1L);

        CreateAppointmentResponse rebookedByBuyerB = appointmentService.createAppointment(
                BUYER_B,
                CreateAppointmentRequest.builder()
                        .propertyId(PROP_ID)
                        .scheduledDate(secondFutureDate.toString())
                        .timeSlot("15:00-16:00")
                        .visitType("IN_PERSON")
                        .build()
        );
        assertThat(rebookedByBuyerB.getStatus()).isEqualTo("PENDING");
    }

    @Test
    @DisplayName("PostgreSQL concurrency: two buyers simultaneously booking the same slot allows only one to succeed")
    void concurrentBookingSameSlot_OnlyOneSucceeds() throws Exception {
        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger conflictCount = new AtomicInteger(0);
        List<Future<?>> futures = new ArrayList<>();

        UUID[] buyers = {BUYER_A, BUYER_B};
        for (int i = 0; i < threads; i++) {
            final UUID buyer = buyers[i];
            futures.add(executor.submit(() -> {
                ready.countDown();
                try {
                    start.await();
                    appointmentService.createAppointment(
                            buyer,
                            CreateAppointmentRequest.builder()
                                    .propertyId(PROP_ID)
                                    .scheduledDate(futureDate.toString())
                                    .timeSlot("10:30-11:30")
                                    .visitType("IN_PERSON")
                                    .build()
                    );
                    successCount.incrementAndGet();
                } catch (BusinessException ex) {
                    if (ex.getErrorCode() == CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE) {
                        conflictCount.incrementAndGet();
                    } else {
                        throw new RuntimeException(ex);
                    }
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }));
        }

        ready.await();
        start.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        executor.shutdown();

        assertThat(successCount.get()).isEqualTo(1);
        assertThat(conflictCount.get()).isEqualTo(1);
    }

    @Test
    @DisplayName("Ownership isolation: Buyer B cannot view, reschedule, or cancel Buyer A's appointment")
    void buyerIsolation_Enforced() {
        CreateAppointmentResponse bookedByA = appointmentService.createAppointment(
                BUYER_A,
                CreateAppointmentRequest.builder()
                        .propertyId(PROP_ID)
                        .scheduledDate(futureDate.toString())
                        .timeSlot("09:00-10:00")
                        .visitType("IN_PERSON")
                        .build()
        );

        assertThat(appointmentService.getAppointments(BUYER_B, null, 1, 10).getItems()).isEmpty();

        assertThatThrownBy(() -> appointmentService.rescheduleAppointment(
                BUYER_B,
                bookedByA.getAppointmentId(),
                RescheduleAppointmentRequest.builder()
                        .scheduledDate(secondFutureDate.toString())
                        .timeSlot("15:00-16:00")
                        .build()
        ))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_FORBIDDEN_ACCESS));

        assertThatThrownBy(() -> appointmentService.cancelAppointment(
                BUYER_B,
                bookedByA.getAppointmentId(),
                new CancelAppointmentRequest("Unauthorized cancel")
        ))
                .isInstanceOf(BusinessException.class)
                .satisfies(ex -> assertThat(((BusinessException) ex).getErrorCode())
                        .isEqualTo(CommerceErrorCode.RE_FORBIDDEN_ACCESS));
    }
}
