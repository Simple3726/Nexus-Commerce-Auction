package com.nexus.user.application.service;

import com.nexus.user.application.dto.UserPaymentMethodRequest;
import com.nexus.user.application.dto.UserPaymentMethodResponse;

import java.util.List;
import java.util.UUID;

public interface UserPaymentMethodService {

    List<UserPaymentMethodResponse> getPaymentMethods(UUID userId);

    UserPaymentMethodResponse getPaymentMethodById(UUID userId, UUID paymentMethodId);

    UserPaymentMethodResponse createPaymentMethod(UUID userId, UserPaymentMethodRequest request);

    UserPaymentMethodResponse updatePaymentMethod(UUID userId, UUID paymentMethodId, UserPaymentMethodRequest request);

    UserPaymentMethodResponse setDefaultPaymentMethod(UUID userId, UUID paymentMethodId);

    void deletePaymentMethod(UUID userId, UUID paymentMethodId);
}

