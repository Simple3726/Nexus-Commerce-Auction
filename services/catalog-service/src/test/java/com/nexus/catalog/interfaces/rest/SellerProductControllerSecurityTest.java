package com.nexus.catalog.interfaces.rest;

import com.nexus.catalog.application.dto.response.PaginationResponse;
import com.nexus.catalog.application.dto.response.ProductListData;
import com.nexus.catalog.application.dto.response.ProductListEnvelope;
import com.nexus.catalog.application.service.ProductService;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SellerProductController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class SellerProductControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductService productService;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void guestCannotListSellerProducts() throws Exception {
        mockMvc.perform(get("/api/v1/seller/products"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void buyerCannotListSellerProducts() throws Exception {
        UUID userId = UUID.randomUUID();
        when(jwtDecoder.decode("buyer-token")).thenReturn(jwt(userId, "BUYER"));

        mockMvc.perform(get("/api/v1/seller/products")
                        .header("Authorization", "Bearer buyer-token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void sellerCanListOwnProducts() throws Exception {
        UUID sellerId = UUID.randomUUID();
        when(jwtDecoder.decode("seller-token")).thenReturn(jwt(sellerId, "SELLER"));
        when(productService.getSellerProductCards(eq(sellerId), any(), eq(1), eq(20), eq("newest")))
                .thenReturn(ProductListEnvelope.of(new ProductListData(Collections.emptyList(), new PaginationResponse(1, 20, 0, 0))));

        mockMvc.perform(get("/api/v1/seller/products")
                        .header("Authorization", "Bearer seller-token"))
                .andExpect(status().isOk());

        verify(productService).getSellerProductCards(eq(sellerId), isNull(), eq(1), eq(20), eq("newest"));
    }

    @Test
    void adminCanListSellerProducts() throws Exception {
        UUID adminId = UUID.randomUUID();
        when(jwtDecoder.decode("admin-token")).thenReturn(jwt(adminId, "ADMIN"));
        when(productService.getSellerProductCards(eq(adminId), any(), eq(1), eq(20), eq("newest")))
                .thenReturn(ProductListEnvelope.of(new ProductListData(Collections.emptyList(), new PaginationResponse(1, 20, 0, 0))));

        mockMvc.perform(get("/api/v1/seller/products")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk());

        verify(productService).getSellerProductCards(eq(adminId), isNull(), eq(1), eq(20), eq("newest"));
    }

    private Jwt jwt(UUID userId, String role) {
        return new Jwt(
                "token-value",
                Instant.now(),
                Instant.now().plusSeconds(3600),
                Map.of("alg", "none"),
                Map.of("sub", userId.toString(), "role", role)
        );
    }
}
