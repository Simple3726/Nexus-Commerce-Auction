package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.application.port.SellerVerificationService;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.security.oauth2.resource.servlet.OAuth2ResourceServerAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ProductController.class, excludeAutoConfiguration = {
        SecurityAutoConfiguration.class, OAuth2ResourceServerAutoConfiguration.class
})
@Import({GlobalExceptionHandler.class, TraceIdFilter.class})
class ProductControllerExceptionHandlingTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductService productService;

    @MockBean
    private SellerVerificationService sellerVerificationService;

    @MockBean
    private com.nexus.catalog.application.service.SearchService searchService;

    @Test
    void invalidUuidReturnsValidationError() throws Exception {
        String traceId = "invalid-uuid-trace";

        mockMvc.perform(get("/api/v1/products/abc123").header(TraceIdFilter.HEADER, traceId))
                .andExpect(status().isBadRequest())
                .andExpect(header().string(TraceIdFilter.HEADER, traceId))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"))
                .andExpect(jsonPath("$.error.message").value("Invalid parameter: id"))
                .andExpect(jsonPath("$.traceId").value(traceId))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    void missingProductKeepsBusinessExceptionResponse() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductById(productId))
                .thenThrow(new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        mockMvc.perform(get("/api/v1/products/{id}", productId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("CAT_PRODUCT_NOT_FOUND"));
    }

    @Test
    void invalidQueryParamKeepsValidationResponse() throws Exception {
        when(productService.getProductCards(0, 20, "newest"))
                .thenThrow(new BusinessException(CatalogErrorCode.INVALID_REQUEST, "Page must be greater than or equal to 1"));

        mockMvc.perform(get("/api/v1/products").param("page", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_REQUEST"));
    }

    @Test
    void unexpectedExceptionKeepsInternalErrorResponse() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductById(productId)).thenThrow(new RuntimeException("unexpected"));

        mockMvc.perform(get("/api/v1/products/{id}", productId))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error.code").value("COMMON_INTERNAL"));
    }

    @Test
    void getProductSellerInfo_whenInvalidUuid_returnsBadRequest() throws Exception {
        mockMvc.perform(get("/api/v1/products/invalid-uuid/seller"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
    }

    @Test
    void getProductSellerInfo_whenProductNotFound_returnsNotFound() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductSellerInfo(productId))
                .thenThrow(new BusinessException(CatalogErrorCode.PRODUCT_NOT_FOUND));

        mockMvc.perform(get("/api/v1/products/{productId}/seller", productId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_PRODUCT_NOT_FOUND"));
    }

    @Test
    void getProductSellerInfo_whenStoreNotFound_returnsNotFound() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductSellerInfo(productId))
                .thenThrow(new BusinessException(CatalogErrorCode.STORE_NOT_FOUND));

        mockMvc.perform(get("/api/v1/products/{productId}/seller", productId))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_STORE_NOT_FOUND"));
    }

    @Test
    void getProductSellerInfo_whenServiceUnavailable_returnsServiceUnavailable() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductSellerInfo(productId))
                .thenThrow(new BusinessException(CatalogErrorCode.SELLER_VERIFICATION_UNAVAILABLE));

        mockMvc.perform(get("/api/v1/products/{productId}/seller", productId))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("CAT_SELLER_VERIFICATION_UNAVAILABLE"));
    }
}
