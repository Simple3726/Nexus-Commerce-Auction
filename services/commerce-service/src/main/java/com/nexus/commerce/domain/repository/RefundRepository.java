package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.Refund;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RefundRepository {

    Refund save(Refund refund);

    Optional<Refund> findById(UUID refundId);

    List<Refund> findByPaymentId(UUID paymentId);

    List<Refund> findByOrderId(UUID orderId);

    List<Refund> findPendingRefunds(int limit);
}
