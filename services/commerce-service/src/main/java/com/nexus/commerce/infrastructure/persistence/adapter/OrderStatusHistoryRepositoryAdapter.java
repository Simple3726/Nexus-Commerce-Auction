package com.nexus.commerce.infrastructure.persistence.adapter;

import com.nexus.commerce.domain.model.OrderStatusHistory;
import com.nexus.commerce.domain.repository.OrderStatusHistoryRepository;
import com.nexus.commerce.infrastructure.persistence.entity.OrderStatusHistoryJpaEntity;
import com.nexus.commerce.infrastructure.persistence.repository.OrderStatusHistorySpringDataRepository;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Component
public class OrderStatusHistoryRepositoryAdapter implements OrderStatusHistoryRepository {

    private final OrderStatusHistorySpringDataRepository repository;

    public OrderStatusHistoryRepositoryAdapter(OrderStatusHistorySpringDataRepository repository) {
        this.repository = repository;
    }

    @Override
    public OrderStatusHistory save(OrderStatusHistory history) {
        OrderStatusHistoryJpaEntity entity = toEntity(history);
        OrderStatusHistoryJpaEntity saved = repository.save(entity);
        return toDomain(saved);
    }

    @Override
    public List<OrderStatusHistory> findByOrderId(UUID orderId) {
        return repository.findByOrderIdOrderByChangedAtAsc(orderId).stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    public List<OrderStatusHistory> findByOrderIdIn(Collection<UUID> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            return List.of();
        }
        return repository.findByOrderIdInOrderByChangedAtAsc(orderIds).stream()
                .map(this::toDomain)
                .toList();
    }

    private OrderStatusHistoryJpaEntity toEntity(OrderStatusHistory domain) {
        return OrderStatusHistoryJpaEntity.builder()
                .historyId(domain.getHistoryId() != null ? domain.getHistoryId() : UUID.randomUUID())
                .orderId(domain.getOrderId())
                .oldStatus(domain.getOldStatus())
                .newStatus(domain.getNewStatus())
                .changedBy(domain.getChangedBy())
                .actorRole(domain.getActorRole())
                .changedAt(domain.getChangedAt() != null ? domain.getChangedAt() : Instant.now())
                .note(domain.getNote())
                .build();
    }

    private OrderStatusHistory toDomain(OrderStatusHistoryJpaEntity entity) {
        return OrderStatusHistory.builder()
                .historyId(entity.getHistoryId())
                .orderId(entity.getOrderId())
                .oldStatus(entity.getOldStatus())
                .newStatus(entity.getNewStatus())
                .changedBy(entity.getChangedBy())
                .actorRole(entity.getActorRole())
                .changedAt(entity.getChangedAt())
                .note(entity.getNote())
                .build();
    }
}
