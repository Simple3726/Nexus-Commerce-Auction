package com.nexus.commerce.application.dto.request;

import java.util.List;
import java.util.Map;

public record RequestOrderRefundRequest(
        String reason,
        String description,
        String refundMethod,
        List<Map<String, Object>> items,
        Map<String, Object> bankDetails,
        List<String> proofPhotos
) {}
