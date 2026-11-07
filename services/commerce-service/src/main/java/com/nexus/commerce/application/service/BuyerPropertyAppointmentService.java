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

import java.util.UUID;

public interface BuyerPropertyAppointmentService {

    PropertyAppointmentListResponse getAppointments(UUID buyerId, String status, int page, int limit);

    AvailableSlotsResponse getAvailableSlots(UUID buyerId, String propertyId, String date);

    CreateAppointmentResponse createAppointment(UUID buyerId, CreateAppointmentRequest request);

    RescheduleAppointmentResponse rescheduleAppointment(
            UUID buyerId,
            String appointmentId,
            RescheduleAppointmentRequest request
    );

    CancelAppointmentResponse cancelAppointment(
            UUID buyerId,
            String appointmentId,
            CancelAppointmentRequest request
    );
}
