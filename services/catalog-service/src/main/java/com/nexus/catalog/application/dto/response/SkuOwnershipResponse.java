package com.nexus.catalog.application.dto.response;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class SkuOwnershipResponse {

    private UUID productId;
    private UUID variantId;

    @JsonProperty("sku")
    @JsonAlias({"skuCode", "sku_code"})
    private String sku;

    private UUID sellerId;
    private String productName;
    private String productDescription;
    private String productCondition;
    private String categoryName;
    private String variantName;
    private String imageUrl;
    private List<String> imageUrls;
    private String sellerName;
    private String sellerAvatarUrl;
    private UUID sellerStoreId;
    private String status;
    private String variantStatus;
    private Boolean isAuctionEnabled;
    private Integer stockQuantity;
    private boolean eligible;
    private String ineligibleReason;
}

