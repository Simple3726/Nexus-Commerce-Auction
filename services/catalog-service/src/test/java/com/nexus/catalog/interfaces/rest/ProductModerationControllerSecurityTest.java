package com.nexus.catalog.interfaces.rest;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.catalog.application.dto.response.ProductHideStateResponse;
import com.nexus.catalog.application.security.CategoryManagementActor;
import com.nexus.catalog.application.service.ProductModerationService;
import com.nexus.catalog.domain.model.CatalogActorRole;
import com.nexus.catalog.infrastructure.config.SecurityConfig;
import com.nexus.catalog.infrastructure.exception.CatalogErrorCode;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ProductModerationController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class ProductModerationControllerSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ProductModerationService productModerationService;

    @MockBean
    private CategoryManagementActorResolver actorResolver;

    @MockBean
    private JwtDecoder jwtDecoder;

    @Test
    void adminCanHideAndUnhideUsingTheTransactionalModerationService() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        authenticate("admin-token", adminId, CatalogActorRole.ADMIN);
        when(productModerationService.hideProduct(any(), any()))
                .thenReturn(state(productId, true));
        when(productModerationService.unhideProduct(any(), any()))
                .thenReturn(state(productId, false));

        mockMvc.perform(post("/api/v1/admin/products/{productId}/hide", productId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Policy breach\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.productId").value(productId.toString()))
                .andExpect(jsonPath("$.data.hidden").value(true));
        mockMvc.perform(post("/api/v1/admin/products/{productId}/unhide", productId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Appeal accepted\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hidden").value(false));

        verify(productModerationService).hideProduct(
                argThat(actor -> actor.userId().equals(adminId) && actor.role() == CatalogActorRole.ADMIN),
                argThat(command -> command.productId().equals(productId)
                        && command.reason().equals("Policy breach")));
        verify(productModerationService).unhideProduct(any(),
                argThat(command -> command.productId().equals(productId)
                        && command.reason().equals("Appeal accepted")));
    }

    @Test
    void guestCannotModerateProducts() throws Exception {
        UUID productId = UUID.randomUUID();
        mockMvc.perform(post("/api/v1/admin/products/{productId}/hide", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Policy breach\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/products/{productId}/unhide", productId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Appeal accepted\"}"))
                .andExpect(status().isUnauthorized());
        verify(productModerationService, never()).hideProduct(any(), any());
        verify(productModerationService, never()).unhideProduct(any(), any());
    }

    @Test
    void sellerAndBuyerAreForbiddenFromModeration() throws Exception {
        UUID productId = UUID.randomUUID();
        authenticate("seller-token", UUID.randomUUID(), CatalogActorRole.SELLER);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_MODERATION_ACCESS))
                .when(productModerationService).hideProduct(any(), any());
        mockMvc.perform(post("/api/v1/admin/products/{productId}/hide", productId)
                        .header("Authorization", "Bearer seller-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Policy breach\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_PRODUCT_MODERATION_UNAUTHORIZED"));

        authenticate("buyer-token", UUID.randomUUID(), CatalogActorRole.BUYER);
        doThrow(new BusinessException(CatalogErrorCode.UNAUTHORIZED_PRODUCT_MODERATION_ACCESS))
                .when(productModerationService).unhideProduct(any(), any());
        mockMvc.perform(post("/api/v1/admin/products/{productId}/unhide", productId)
                        .header("Authorization", "Bearer buyer-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Policy breach\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("CAT_PRODUCT_MODERATION_UNAUTHORIZED"));
    }

    @Test
    void blankReasonIsRejectedBeforeTheModerationService() throws Exception {
        UUID productId = UUID.randomUUID();
        authenticate("admin-token", UUID.randomUUID(), CatalogActorRole.ADMIN);

        mockMvc.perform(post("/api/v1/admin/products/{productId}/hide", productId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));
        verify(productModerationService, never()).hideProduct(any(), any());
    }

    @Test
    void repeatedTransitionsReturnTheExistingConflictCode() throws Exception {
        UUID productId = UUID.randomUUID();
        authenticate("admin-token", UUID.randomUUID(), CatalogActorRole.ADMIN);
        doThrow(new BusinessException(CatalogErrorCode.PRODUCT_HIDE_CONFLICT))
                .when(productModerationService).hideProduct(any(), any());
        doThrow(new BusinessException(CatalogErrorCode.PRODUCT_HIDE_CONFLICT))
                .when(productModerationService).unhideProduct(any(), any());

        mockMvc.perform(post("/api/v1/admin/products/{productId}/hide", productId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Retry\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("CAT_PRODUCT_HIDE_CONFLICT"));
        mockMvc.perform(post("/api/v1/admin/products/{productId}/unhide", productId)
                        .header("Authorization", "Bearer admin-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Retry\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("CAT_PRODUCT_HIDE_CONFLICT"));
    }

    @Test
    void invalidJwtIsRejectedBeforeTheController() throws Exception {
        when(jwtDecoder.decode("invalid-token")).thenThrow(new BadJwtException("invalid signature"));

        mockMvc.perform(post("/api/v1/admin/products/{productId}/hide", UUID.randomUUID())
                        .header("Authorization", "Bearer invalid-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Policy breach\"}"))
                .andExpect(status().isUnauthorized());
        verify(productModerationService, never()).hideProduct(any(), any());
    }

    private void authenticate(String tokenValue, UUID userId, CatalogActorRole role) {
        Jwt jwt = jwt(userId, role);
        when(jwtDecoder.decode(tokenValue)).thenReturn(jwt);
        when(actorResolver.resolve(any(Jwt.class)))
                .thenReturn(new CategoryManagementActor(userId, role, jwt.getTokenValue()));
    }

    private Jwt jwt(UUID userId, CatalogActorRole role) {
        Instant now = Instant.now();
        return Jwt.withTokenValue("test-token")
                .header("alg", "RS256")
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .claim("role", role.name())
                .build();
    }

    private ProductHideStateResponse state(UUID productId, boolean hidden) {
        return new ProductHideStateResponse(productId, hidden, UUID.randomUUID(), Instant.now(), "reason",
                null, null, null, 1L);
    }
}
