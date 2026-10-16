package com.nexus.catalog.application.service;

import com.nexus.catalog.application.dto.request.SearchProductQuery;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;

public interface SearchService {

    ProductListEnvelope searchProducts(SearchProductQuery query);
}
