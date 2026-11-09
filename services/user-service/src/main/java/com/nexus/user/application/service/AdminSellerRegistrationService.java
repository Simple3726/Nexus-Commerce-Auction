package com.nexus.user.application.service;

import com.nexus.user.application.dto.AdminReviewSellerRegistrationRequest;
import com.nexus.user.application.dto.SellerRegistrationResponse;
import com.nexus.user.application.dto.TaxVerificationResult;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface AdminSellerRegistrationService {

    Page<SellerRegistrationResponse> getRegistrations(String status, String query, Pageable pageable);

    SellerRegistrationResponse getRegistrationById(UUID registrationId);

    TaxVerificationResult verifyTaxCode(String taxCode);

    SellerRegistrationResponse reviewRegistration(UUID adminId, UUID registrationId, AdminReviewSellerRegistrationRequest request);
}

