package com.nexus.user.application.port;

import com.nexus.user.domain.model.ReputationHistory;

import java.util.List;
import java.util.UUID;

public interface ReputationHistoryRepository {

    ReputationHistory save(ReputationHistory history);

    List<ReputationHistory> findByUserId(UUID userId);
}
