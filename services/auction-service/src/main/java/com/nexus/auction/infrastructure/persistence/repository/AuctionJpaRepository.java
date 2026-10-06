package com.nexus.auction.infrastructure.persistence.repository;

import com.nexus.auction.infrastructure.persistence.entity.AuctionEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuctionJpaRepository extends JpaRepository<AuctionEntity, UUID> {}
