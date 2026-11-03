package com.nexus.commerce.application.service;

import com.nexus.commerce.application.dto.request.ArbitrateDisputeRequest;
import com.nexus.commerce.application.dto.response.DisputeResponse;

import java.util.List;

public interface DisputeService {
    List<DisputeResponse> getAllDisputes();
    DisputeResponse getDisputeByCode(String disputeCode);
    DisputeResponse arbitrateDispute(ArbitrateDisputeRequest request);
}

