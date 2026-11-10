package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.AutocompleteResponse;
import com.nexus.catalog.application.dto.response.ProductCardResponse;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;

import java.util.List;
import java.util.UUID;

public interface SearchService {

    ProductListEnvelope searchProducts(SearchProductQuery query);

    AutocompleteResponse autocomplete(String query);

    List<ProductCardResponse> getSimilarProducts(UUID productId, int limit);

    List<ProductCardResponse> getCompatibleProducts(UUID productId, int limit);
}
