package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.realestate.AvailableSlotsResponse;
import com.nexus.commerce.application.dto.realestate.CancelAppointmentResponse;
import com.nexus.commerce.application.dto.realestate.CreateAppointmentResponse;
import com.nexus.commerce.application.dto.realestate.PropertyAppointmentItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyAppointmentListResponse;
import com.nexus.commerce.application.dto.realestate.RescheduleAppointmentResponse;
import com.nexus.commerce.application.service.BuyerPropertyAppointmentService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(BuyerPropertyAppointmentController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class BuyerPropertyAppointmentControllerTest {

    private static final UUID BUYER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private BuyerPropertyAppointmentService appointmentService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    @DisplayName("GET /api/v1/buyer/real-estate/appointments: 200 OK for ROLE_BUYER matching FE contract with pagination")
    void getAppointments_Success() throws Exception {
        PropertyAppointmentItemResponse item = PropertyAppointmentItemResponse.builder()
                .appointmentId("apt-201")
                .property(PropertyAppointmentItemResponse.PropertySummaryDto.builder()
                        .id("prop-101")
                        .title("Căn hộ 2PN Vinhomes")
                        .build())
                .agent(PropertyAppointmentItemResponse.AgentSummaryDto.builder()
                        .name("Trần Minh")
                        .phone("0909123456")
                        .build())
                .scheduledDate("2026-11-10")
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .status("CONFIRMED")
                .build();

        PropertyAppointmentListResponse response = PropertyAppointmentListResponse.builder()
                .items(List.of(item))
                .pagination(PropertyAppointmentListResponse.PaginationDto.builder()
                        .page(1)
                        .limit(10)
                        .total(1L)
                        .totalElements(1L)
                        .totalPages(1)
                        .build())
                .build();

        when(appointmentService.getAppointments(BUYER_ID, "CONFIRMED", 1, 10))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/buyer/real-estate/appointments")
                        .param("status", "CONFIRMED")
                        .param("page", "1")
                        .param("limit", "10")
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].appointmentId").value("apt-201"))
                .andExpect(jsonPath("$.data.items[0].property.id").value("prop-101"))
                .andExpect(jsonPath("$.data.items[0].property.title").value("Căn hộ 2PN Vinhomes"))
                .andExpect(jsonPath("$.data.items[0].agent.name").value("Trần Minh"))
                .andExpect(jsonPath("$.data.items[0].agent.phone").value("0909123456"))
                .andExpect(jsonPath("$.data.items[0].scheduledDate").value("2026-11-10"))
                .andExpect(jsonPath("$.data.items[0].timeSlot").value("09:00-10:00"))
                .andExpect(jsonPath("$.data.items[0].visitType").value("IN_PERSON"))
                .andExpect(jsonPath("$.data.items[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$.data.pagination.page").value(1))
                .andExpect(jsonPath("$.data.pagination.limit").value(10))
                .andExpect(jsonPath("$.data.pagination.total").value(1))
                .andExpect(jsonPath("$.data.pagination.totalElements").value(1))
                .andExpect(jsonPath("$.data.pagination.totalPages").value(1));
    }

    @Test
    @DisplayName("GET /api/v1/buyer/real-estate/properties/{propertyId}/available-slots: 200 OK with isAvailable field")
    void getAvailableSlots_Success() throws Exception {
        AvailableSlotsResponse response = AvailableSlotsResponse.builder()
                .propertyId("prop-101")
                .date("2026-11-10")
                .slots(List.of(
                        AvailableSlotsResponse.SlotAvailabilityDto.builder()
                                .timeSlot("09:00-10:00")
                                .isAvailable(true)
                                .build(),
                        AvailableSlotsResponse.SlotAvailabilityDto.builder()
                                .timeSlot("10:30-11:30")
                                .isAvailable(false)
                                .build()
                ))
                .build();

        when(appointmentService.getAvailableSlots(BUYER_ID, "prop-101", "2026-11-10"))
                .thenReturn(response);

        mockMvc.perform(get("/api/v1/buyer/real-estate/properties/prop-101/available-slots")
                        .param("date", "2026-11-10")
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.propertyId").value("prop-101"))
                .andExpect(jsonPath("$.data.date").value("2026-11-10"))
                .andExpect(jsonPath("$.data.slots[0].timeSlot").value("09:00-10:00"))
                .andExpect(jsonPath("$.data.slots[0].isAvailable").value(true))
                .andExpect(jsonPath("$.data.slots[1].timeSlot").value("10:30-11:30"))
                .andExpect(jsonPath("$.data.slots[1].isAvailable").value(false));
    }

    @Test
    @DisplayName("POST /api/v1/buyer/real-estate/appointments: 201 Created for ROLE_BUYER")
    void createAppointment_Success() throws Exception {
        CreateAppointmentResponse response = CreateAppointmentResponse.builder()
                .appointmentId("apt-202")
                .status("PENDING")
                .scheduledDate("2026-11-10")
                .timeSlot("09:00-10:00")
                .visitType("IN_PERSON")
                .build();

        when(appointmentService.createAppointment(eq(BUYER_ID), any())).thenReturn(response);

        mockMvc.perform(post("/api/v1/buyer/real-estate/appointments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "propertyId": "prop-101",
                                  "scheduledDate": "2026-11-10",
                                  "timeSlot": "09:00-10:00",
                                  "visitType": "IN_PERSON",
                                  "note": "Xem hướng ban công"
                                }
                                """)
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Appointment booked"))
                .andExpect(jsonPath("$.data.appointmentId").value("apt-202"))
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.scheduledDate").value("2026-11-10"))
                .andExpect(jsonPath("$.data.timeSlot").value("09:00-10:00"))
                .andExpect(jsonPath("$.data.visitType").value("IN_PERSON"));
    }

    @Test
    @DisplayName("PATCH /api/v1/buyer/real-estate/appointments/{id}/reschedule: 200 OK for ROLE_BUYER")
    void rescheduleAppointment_Success() throws Exception {
        RescheduleAppointmentResponse response = RescheduleAppointmentResponse.builder()
                .appointmentId("apt-202")
                .status("RESCHEDULED")
                .scheduledDate("2026-11-12")
                .timeSlot("15:00-16:00")
                .build();

        when(appointmentService.rescheduleAppointment(eq(BUYER_ID), eq("apt-202"), any()))
                .thenReturn(response);

        mockMvc.perform(patch("/api/v1/buyer/real-estate/appointments/apt-202/reschedule")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "scheduledDate": "2026-11-12",
                                  "timeSlot": "15:00-16:00",
                                  "reason": "Đổi lịch công tác"
                                }
                                """)
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Appointment rescheduled"))
                .andExpect(jsonPath("$.data.appointmentId").value("apt-202"))
                .andExpect(jsonPath("$.data.status").value("RESCHEDULED"))
                .andExpect(jsonPath("$.data.scheduledDate").value("2026-11-12"))
                .andExpect(jsonPath("$.data.timeSlot").value("15:00-16:00"));
    }

    @Test
    @DisplayName("PATCH /api/v1/buyer/real-estate/appointments/{id}/cancel: 200 OK for ROLE_BUYER")
    void cancelAppointment_Success() throws Exception {
        CancelAppointmentResponse response = CancelAppointmentResponse.builder()
                .appointmentId("apt-202")
                .status("CANCELLED")
                .cancelledAt(Instant.parse("2026-11-02T11:00:00Z"))
                .build();

        when(appointmentService.cancelAppointment(eq(BUYER_ID), eq("apt-202"), any()))
                .thenReturn(response);

        mockMvc.perform(patch("/api/v1/buyer/real-estate/appointments/apt-202/cancel")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cancelReason": "Đã tìm được căn khác phù hợp hơn"
                                }
                                """)
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Appointment cancelled"))
                .andExpect(jsonPath("$.data.appointmentId").value("apt-202"))
                .andExpect(jsonPath("$.data.status").value("CANCELLED"))
                .andExpect(jsonPath("$.data.cancelledAt").value("2026-11-02T11:00:00Z"));
    }

    @Test
    @DisplayName("Security: returns 401 Unauthorized when no JWT is provided on all 5 endpoints")
    void unauthenticatedRequests_Return401() throws Exception {
        mockMvc.perform(get("/api/v1/buyer/real-estate/appointments"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/buyer/real-estate/properties/prop-101/available-slots").param("date", "2026-11-10"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/buyer/real-estate/appointments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/v1/buyer/real-estate/appointments/apt-202/reschedule")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/v1/buyer/real-estate/appointments/apt-202/cancel")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Security: returns 403 Forbidden when authenticated with ROLE_SELLER")
    void nonBuyerRole_Returns403() throws Exception {
        mockMvc.perform(get("/api/v1/buyer/real-estate/appointments")
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "SELLER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_SELLER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Conflict: returns 409 when slot is already booked")
    void createAppointment_Conflict_Returns409() throws Exception {
        when(appointmentService.createAppointment(eq(BUYER_ID), any()))
                .thenThrow(new BusinessException(CommerceErrorCode.RE_APPOINTMENT_SLOT_UNAVAILABLE));

        mockMvc.perform(post("/api/v1/buyer/real-estate/appointments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "propertyId": "prop-101",
                                  "scheduledDate": "2026-11-10",
                                  "timeSlot": "09:00-10:00",
                                  "visitType": "IN_PERSON"
                                }
                                """)
                        .with(jwt().jwt(j -> j.subject(BUYER_ID.toString()).claim("role", "BUYER"))
                                .authorities(new SimpleGrantedAuthority("ROLE_BUYER"))))
                .andExpect(status().isConflict());
    }
}
