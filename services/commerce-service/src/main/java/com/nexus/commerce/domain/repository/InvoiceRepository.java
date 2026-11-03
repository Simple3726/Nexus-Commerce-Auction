package com.nexus.commerce.domain.repository;

import com.nexus.commerce.domain.model.Invoice;

import java.util.Optional;
import java.util.UUID;

public interface InvoiceRepository {

    Invoice save(Invoice invoice);

    Optional<Invoice> findById(UUID invoiceId);

    Optional<Invoice> findByOrderId(UUID orderId);

    Optional<Invoice> findByInvoiceNumber(String invoiceNumber);
}
