package com.nexus.user.application.dto;

import java.util.UUID;

public record InternalSellerBatchItemResponse(
        UUID sellerId,
        String sellerName,
        String storeName,
        String fullName,
        String storeStatus
) {}
