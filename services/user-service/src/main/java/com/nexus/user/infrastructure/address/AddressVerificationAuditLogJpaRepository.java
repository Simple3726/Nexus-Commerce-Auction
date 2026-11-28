package com.nexus.user.infrastructure.address;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AddressVerificationAuditLogJpaRepository extends JpaRepository<AddressVerificationAuditLogJpaEntity, UUID> {
}
