package com.nexus.user.application.service;

import com.nexus.user.application.dto.CheckSlugResponse;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.SubmitSellerRegistrationRequest;
import com.nexus.user.application.dto.UpdateSellerRegistrationRequest;

import java.util.UUID;

public interface SellerRegistrationService {

    SellerRegistrationResponse submitRegistration(UUID userId, SubmitSellerRegistrationRequest request);

    SellerRegistrationResponse getCurrentRegistration(UUID userId);

    SellerRegistrationResponse updateRegistration(UUID userId, UUID registrationId, UpdateSellerRegistrationRequest request);

    CheckSlugResponse checkSlugAvailability(String slug);
}

