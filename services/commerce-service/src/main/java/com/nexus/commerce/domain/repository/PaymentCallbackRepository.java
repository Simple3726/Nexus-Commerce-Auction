package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.PaymentCallback;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentCallbackRepository {

    PaymentCallback save(PaymentCallback callback);

    Optional<PaymentCallback> findById(UUID callbackId);

    Optional<PaymentCallback> findByProviderAndProviderEventId(String provider, String providerEventId);

    boolean existsByProviderAndProviderEventId(String provider, String providerEventId);

    List<PaymentCallback> findUnprocessedForUpdate(int limit);
}
