package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;
import com.nexus.commerce.application.dto.response.InternalDisputeSnapshotResponse;

import java.util.List;
import java.util.UUID;

public interface DisputeService {
    List<DisputeResponse> getAllDisputes();
    DisputeResponse getDisputeByCode(String disputeCode);
    UUID resolveDisputeId(String identifier);
    InternalDisputeSnapshotResponse getInternalDisputeSnapshot(String identifier);
    DisputeResponse arbitrateDispute(ArbitrateDisputeRequest request);
}

