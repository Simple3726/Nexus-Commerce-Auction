package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.ProductListData;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.dto.response.ProductResponse;
import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.domain.model.ProductCondition;
import com.nexus.catalog.domain.model.ProductStatus;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ProductController.class)
@Import(SecurityConfig.class)
class ProductControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductService productService;

    @Test
    void guestCanReadProductListing() throws Exception {
        when(productService.getProductCards(1, 20, "newest")).thenReturn(ProductListEnvelope.of(
                new ProductListData(Collections.emptyList(), new PaginationResponse(1, 20, 0, 0))));

        mockMvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk());
    }

    @Test
    void guestCanReadProductDetail() throws Exception {
        UUID productId = UUID.randomUUID();
        when(productService.getProductById(productId)).thenReturn(productResponse(productId));

        mockMvc.perform(get("/api/v1/products/{id}", productId))
                .andExpect(status().isOk());
    }

    @Test
    void guestCannotModifyProducts() throws Exception {
        UUID productId = UUID.randomUUID();

        mockMvc.perform(post("/api/v1/products").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/v1/products/{id}", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/v1/products/{id}", productId))
                .andExpect(status().isForbidden());

        verify(productService, org.mockito.Mockito.never()).createProduct(any());
        verify(productService, org.mockito.Mockito.never()).updateProduct(eq(productId), any());
        verify(productService, org.mockito.Mockito.never()).deleteProduct(productId);
    }

    @Test
    void guestCannotAccessOtherApi() throws Exception {
        mockMvc.perform(get("/api/v1/other"))
                .andExpect(status().isForbidden());
    }

    private ProductResponse productResponse(UUID productId) {
        return new ProductResponse(
                productId,
                UUID.randomUUID(),
                UUID.randomUUID(),
                "Product name",
                "Description",
                ProductCondition.NEW,
                new BigDecimal("125000"),
                "VND",
                false,
                ProductStatus.ACTIVE,
                0L,
                null,
                null
        );
    }
}
