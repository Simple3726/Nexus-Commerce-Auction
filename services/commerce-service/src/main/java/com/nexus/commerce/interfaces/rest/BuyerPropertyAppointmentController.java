package com.nexus.commerce.interfaces.rest;

import com.nexus.commerce.application.dto.realestate.AvailableSlotsResponse;
import com.nexus.commerce.application.dto.realestate.CancelAppointmentRequest;
import com.nexus.commerce.application.dto.realestate.CancelAppointmentResponse;
import com.nexus.commerce.application.dto.realestate.CreateAppointmentRequest;
import com.nexus.commerce.application.dto.realestate.CreateAppointmentResponse;
import com.nexus.commerce.application.dto.realestate.PropertyAppointmentItemResponse;
import com.nexus.commerce.application.dto.realestate.PropertyAppointmentListResponse;
import com.nexus.commerce.application.dto.realestate.RescheduleAppointmentRequest;
import com.nexus.commerce.application.dto.realestate.RescheduleAppointmentResponse;
import com.nexus.commerce.application.service.BuyerPropertyAppointmentService;
import com.nexus.commerce.domain.exception.CommerceErrorCode;
import com.nexus.common.api.ApiResponse;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/buyer/real-estate")
@RequiredArgsConstructor
@Tag(name = "Buyer Property Appointments", description = "Buyer Real Estate Property Viewing Appointment Management APIs")
public class BuyerPropertyAppointmentController {

    private final BuyerPropertyAppointmentService appointmentService;

    @GetMapping("/appointments")
    @Operation(summary = "Get list of buyer property viewing appointments")
    public ApiResponse<PropertyAppointmentListResponse> getAppointments(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        PropertyAppointmentListResponse data = appointmentService.getAppointments(buyerId, status, page, limit);
        return ApiResponse.ok(data, traceId());
    }

    @GetMapping("/properties/{propertyId}/available-slots")
    @Operation(summary = "Get available viewing time slots for a property on a specific date")
    public ApiResponse<AvailableSlotsResponse> getAvailableSlots(
            @PathVariable("propertyId") String propertyId,
            @RequestParam("date") String date,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        AvailableSlotsResponse data = appointmentService.getAvailableSlots(buyerId, propertyId, date);
        return ApiResponse.ok(data, traceId());
    }

    @PostMapping("/appointments")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Book a new property viewing appointment")
    public ApiResponse<CreateAppointmentResponse> createAppointment(
            @Valid @RequestBody CreateAppointmentRequest request,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        CreateAppointmentResponse data = appointmentService.createAppointment(buyerId, request);
        return ApiResponse.ok("Appointment booked", data, traceId());
    }

    @PatchMapping("/appointments/{id}/reschedule")
    @Operation(summary = "Reschedule an existing property viewing appointment")
    public ApiResponse<RescheduleAppointmentResponse> rescheduleAppointment(
            @PathVariable("id") String appointmentId,
            @Valid @RequestBody RescheduleAppointmentRequest request,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        RescheduleAppointmentResponse data = appointmentService.rescheduleAppointment(buyerId, appointmentId, request);
        return ApiResponse.ok("Appointment rescheduled", data, traceId());
    }

    @PatchMapping("/appointments/{id}/cancel")
    @Operation(summary = "Cancel an existing property viewing appointment")
    public ApiResponse<CancelAppointmentResponse> cancelAppointment(
            @PathVariable("id") String appointmentId,
            @RequestBody(required = false) CancelAppointmentRequest request,
            Authentication auth
    ) {
        UUID buyerId = requireBuyer(auth);
        CancelAppointmentResponse data = appointmentService.cancelAppointment(buyerId, appointmentId, request);
        return ApiResponse.ok("Appointment cancelled", data, traceId());
    }

    private UUID requireBuyer(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            throw new BusinessException(CommerceErrorCode.FORBIDDEN_BUYER_ONLY, "Authentication is required");
        }
        if (!CurrentUser.canBuy(auth)) {
            throw new BusinessException(
                    CommerceErrorCode.FORBIDDEN_BUYER_ONLY,
                    "Only BUYER or SELLER role is authorized for property appointment operations"
            );
        }
        return CurrentUser.id(auth);
    }

    private String traceId() {
        String trace = MDC.get(TraceIdFilter.MDC_KEY);
        return trace != null ? trace : UUID.randomUUID().toString();
    }
}
