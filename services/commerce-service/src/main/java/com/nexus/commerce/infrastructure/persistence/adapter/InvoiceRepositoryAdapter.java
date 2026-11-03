package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.Invoice;
import com.nexus.commerce.domain.model.InvoiceStatus;
import com.nexus.commerce.domain.repository.InvoiceRepository;
import com.nexus.commerce.infrastructure.persistence.entity.InvoiceJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.InvoiceSpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Component
public class InvoiceRepositoryAdapter implements InvoiceRepository {

    private final InvoiceSpringDataRepository repository;

    public InvoiceRepositoryAdapter(InvoiceSpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public Invoice save(Invoice invoice) {
        InvoiceJpaEntity entity = toEntity(invoice);
        InvoiceJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public Optional<Invoice> findById(UUID invoiceId) {
        return repository.findById(invoiceId).map(this::toDomain);
    }

    @Override
    public Optional<Invoice> findByOrderId(UUID orderId) {
        return repository.findByOrderId(orderId).map(this::toDomain);
    }

    @Override
    public Optional<Invoice> findByInvoiceNumber(String invoiceNumber) {
        return repository.findByInvoiceNumber(invoiceNumber).map(this::toDomain);
    }

    private InvoiceJpaEntity toEntity(Invoice domain) {
        return InvoiceJpaEntity.builder()
                .invoiceId(domain.getInvoiceId())
                .orderId(domain.getOrderId())
                .invoiceNumber(domain.getInvoiceNumber())
                .amount(domain.getAmount())
                .currency(domain.getCurrency() != null ? domain.getCurrency() : "VND")
                .taxAmount(domain.getTaxAmount())
                .billingInfo(domain.getBillingInfo())
                .status(domain.getStatus() != null ? domain.getStatus().name() : InvoiceStatus.DRAFT.name())
                .documentUrl(domain.getDocumentUrl())
                .issuedAt(domain.getIssuedAt())
                .createdAt(domain.getCreatedAt() != null ? domain.getCreatedAt() : Instant.now())
                .updatedAt(domain.getUpdatedAt() != null ? domain.getUpdatedAt() : Instant.now())
                .build();
    }

    private Invoice toDomain(InvoiceJpaEntity entity) {
        InvoiceStatus status = null;
        if (entity.getStatus() != null) {
            try {
                status = InvoiceStatus.valueOf(entity.getStatus());
            } catch (IllegalArgumentException ignored) {
            }
        }
        return Invoice.builder()
                .invoiceId(entity.getInvoiceId())
                .orderId(entity.getOrderId())
                .invoiceNumber(entity.getInvoiceNumber())
                .amount(entity.getAmount())
                .currency(entity.getCurrency())
                .taxAmount(entity.getTaxAmount())
                .billingInfo(entity.getBillingInfo())
                .status(status)
                .documentUrl(entity.getDocumentUrl())
                .issuedAt(entity.getIssuedAt())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
