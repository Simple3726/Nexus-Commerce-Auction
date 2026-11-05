package com.nexus.commerce.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyRequest;
import com.nexus.commerce.application.dto.realestate.AddFavoritePropertyResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyItemResponse;
import com.nexus.commerce.application.dto.realestate.FavoritePropertyListResponse;
import com.nexus.commerce.application.dto.realestate.PropertySpecsDto;
import com.nexus.commerce.application.dto.realestate.RemoveFavoritePropertyResponse;
import com.nexus.commerce.application.service.BuyerFavoritePropertyService;
import com.nexus.commerce.infrastructure.security.SecurityConfig;
import com.nexus.common.api.GlobalExceptionHandler;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(BuyerFavoritePropertyController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class BuyerFavoritePropertyControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private BuyerFavoritePropertyService favoritePropertyService;

    @MockBean
    private JwtDecoder jwtDecoder;

    private final UUID buyerId = UUID.fromString("11111111-1111-4111-8111-111111111111");

    // =========================================================================
    // GET /api/v1/buyer/real-estate/favorites
    // =========================================================================

    @Test
    @DisplayName("GET /favorites: 200 OK with valid BUYER JWT and returns contract structure")
    void getFavorites_authenticatedBuyer_returns200OkWithPagination() throws Exception {
        FavoritePropertyListResponse mockResponse = FavoritePropertyListResponse.builder()
                .items(List.of(
                        FavoritePropertyItemResponse.builder()
                                .propertyId("prop-101")
                                .title("Căn hộ 2PN Vinhomes")
                                .price(new BigDecimal("4500000000"))
                                .location("Q.9, TP.HCM")
                                .specs(PropertySpecsDto.builder()
                                        .beds(2)
                                        .baths(2)
                                        .area("68m2")
                                        .build())
                                .savedAt(Instant.parse("2026-11-01T08:00:00Z"))
                                .build()
                ))
                .pagination(FavoritePropertyListResponse.PaginationDto.builder()
                        .page(1)
                        .limit(9)
                        .total(12)
                        .build())
                .build();

        when(favoritePropertyService.getFavorites(eq(buyerId), eq(1), eq(9), eq("price_asc"), eq("Vinhomes")))
                .thenReturn(mockResponse);

        mockMvc.perform(get("/api/v1/buyer/real-estate/favorites")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "BUYER")))
                        .param("page", "1")
                        .param("limit", "9")
                        .param("sort", "price_asc")
                        .param("search", "Vinhomes")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].propertyId").value("prop-101"))
                .andExpect(jsonPath("$.data.items[0].title").value("Căn hộ 2PN Vinhomes"))
                .andExpect(jsonPath("$.data.items[0].price").value(4500000000L))
                .andExpect(jsonPath("$.data.items[0].location").value("Q.9, TP.HCM"))
                .andExpect(jsonPath("$.data.items[0].specs.beds").value(2))
                .andExpect(jsonPath("$.data.items[0].specs.baths").value(2))
                .andExpect(jsonPath("$.data.items[0].specs.area").value("68m2"))
                .andExpect(jsonPath("$.data.items[0].savedAt").value("2026-11-01T08:00:00Z"))
                .andExpect(jsonPath("$.data.pagination.page").value(1))
                .andExpect(jsonPath("$.data.pagination.limit").value(9))
                .andExpect(jsonPath("$.data.pagination.total").value(12));
    }

    @Test
    @DisplayName("GET /favorites: 401 Unauthorized when unauthenticated")
    void getFavorites_unauthenticated_returns401Unauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/buyer/real-estate/favorites")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("GET /favorites: 403 Forbidden when authenticated as SELLER instead of BUYER")
    void getFavorites_nonBuyerRole_returns403Forbidden() throws Exception {
        mockMvc.perform(get("/api/v1/buyer/real-estate/favorites")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "SELLER")))
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
    }

    // =========================================================================
    // POST /api/v1/buyer/real-estate/favorites
    // =========================================================================

    @Test
    @DisplayName("POST /favorites: 201 Created with valid BUYER JWT and request payload")
    void addFavorite_authenticatedBuyer_returns201Created() throws Exception {
        AddFavoritePropertyResponse mockResponse = AddFavoritePropertyResponse.builder()
                .favoriteId("fav-501")
                .propertyId("prop-102")
                .createdAt(Instant.parse("2026-11-02T10:15:00Z"))
                .build();

        when(favoritePropertyService.addFavorite(eq(buyerId), any(AddFavoritePropertyRequest.class)))
                .thenReturn(mockResponse);

        AddFavoritePropertyRequest body = AddFavoritePropertyRequest.builder()
                .propertyId("prop-102")
                .build();

        mockMvc.perform(post("/api/v1/buyer/real-estate/favorites")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Property added to favorites"))
                .andExpect(jsonPath("$.data.favoriteId").value("fav-501"))
                .andExpect(jsonPath("$.data.propertyId").value("prop-102"))
                .andExpect(jsonPath("$.data.createdAt").value("2026-11-02T10:15:00Z"));
    }

    @Test
    @DisplayName("POST /favorites: 400 Bad Request when propertyId is blank")
    void addFavorite_invalidPayload_returns400BadRequest() throws Exception {
        AddFavoritePropertyRequest invalidBody = AddFavoritePropertyRequest.builder()
                .propertyId("")
                .build();

        mockMvc.perform(post("/api/v1/buyer/real-estate/favorites")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "BUYER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidBody)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("POST /favorites: 401 Unauthorized when unauthenticated")
    void addFavorite_unauthenticated_returns401Unauthorized() throws Exception {
        AddFavoritePropertyRequest body = AddFavoritePropertyRequest.builder()
                .propertyId("prop-102")
                .build();

        mockMvc.perform(post("/api/v1/buyer/real-estate/favorites")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("POST /favorites: 403 Forbidden when authenticated as ADMIN instead of BUYER")
    void addFavorite_nonBuyerRole_returns403Forbidden() throws Exception {
        AddFavoritePropertyRequest body = AddFavoritePropertyRequest.builder()
                .propertyId("prop-102")
                .build();

        mockMvc.perform(post("/api/v1/buyer/real-estate/favorites")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden());
    }

    // =========================================================================
    // DELETE /api/v1/buyer/real-estate/favorites/{propertyId}
    // =========================================================================

    @Test
    @DisplayName("DELETE /favorites/{propertyId}: 200 OK with valid BUYER JWT")
    void removeFavorite_authenticatedBuyer_returns200Ok() throws Exception {
        RemoveFavoritePropertyResponse mockResponse = RemoveFavoritePropertyResponse.builder()
                .removedPropertyId("prop-101")
                .build();

        when(favoritePropertyService.removeFavorite(eq(buyerId), eq("prop-101")))
                .thenReturn(mockResponse);

        mockMvc.perform(delete("/api/v1/buyer/real-estate/favorites/{propertyId}", "prop-101")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "BUYER")))
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Removed from favorites"))
                .andExpect(jsonPath("$.data.removedPropertyId").value("prop-101"));
    }

    @Test
    @DisplayName("DELETE /favorites/{propertyId}: 401 Unauthorized when unauthenticated")
    void removeFavorite_unauthenticated_returns401Unauthorized() throws Exception {
        mockMvc.perform(delete("/api/v1/buyer/real-estate/favorites/{propertyId}", "prop-101")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("DELETE /favorites/{propertyId}: 403 Forbidden when authenticated as SELLER instead of BUYER")
    void removeFavorite_nonBuyerRole_returns403Forbidden() throws Exception {
        mockMvc.perform(delete("/api/v1/buyer/real-estate/favorites/{propertyId}", "prop-101")
                        .with(jwt().jwt(builder -> builder.subject(buyerId.toString()).claim("role", "SELLER")))
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
    }
}

