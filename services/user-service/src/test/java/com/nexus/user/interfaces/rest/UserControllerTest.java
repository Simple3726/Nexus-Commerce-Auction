package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.UserService;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UserControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    @Mock
    private UserService userService;

    private UUID userId;
    private Authentication auth;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();

        Jwt jwt = Jwt.withTokenValue("mock-access-token")
                .header("alg", "none")
                .claim("sub", userId.toString())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        auth = new JwtAuthenticationToken(jwt);

        UserController userController = new UserController(userService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(userController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/users/profile successfully returns user profile")
    void getProfile_Success() throws Exception {
        UserProfileResponse res = new UserProfileResponse(
                userId,
                "Nguyen Van A",
                "a@nexus.test",
                "0912345678",
                "MALE",
                "012345678901",
                "123 Ha Noi",
                LocalDate.of(1995, 1, 1),
                "BUYER",
                100,
                0,
                0
        );

        when(userService.getProfile(userId)).thenReturn(res);

        mockMvc.perform(get("/api/v1/users/profile")
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.email").value("a@nexus.test"))
                .andExpect(jsonPath("$.data.full_name").value("Nguyen Van A"));
    }

    @Test
    @DisplayName("PUT /api/v1/users/profile successfully updates user profile")
    void updateProfile_Success() throws Exception {
        UpdateProfileRequest req = new UpdateProfileRequest(
                "Nguyen Van Updated",
                "FEMALE",
                "456 Da Nang",
                LocalDate.of(1996, 2, 2),
                null
        );
        IdResponse res = new IdResponse(userId);

        when(userService.updateProfile(eq(userId), any(UpdateProfileRequest.class))).thenReturn(res);

        mockMvc.perform(put("/api/v1/users/profile")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Profile updated successfully"))
                .andExpect(jsonPath("$.data.id").value(userId.toString()));
    }

    @Test
    @DisplayName("POST /api/v1/users/change-password succeeds with old_password and new_password")
    void changePassword_Success() throws Exception {
        doNothing().when(userService).changePassword(eq(userId), any(ChangePasswordRequest.class));

        String requestJson = """
                {
                    "old_password": "OldPassword123@",
                    "new_password": "NewPassword123@"
                }
                """;

        mockMvc.perform(post("/api/v1/users/change-password")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Password changed successfully"));

        verify(userService, times(1)).changePassword(eq(userId), any(ChangePasswordRequest.class));
    }

    @Test
    @DisplayName("POST /api/v1/users/change-password fails when old_password is blank or new_password is too short")
    void changePassword_ValidationError() throws Exception {
        String invalidJson = """
                {
                    "old_password": "",
                    "new_password": "short"
                }
                """;

        mockMvc.perform(post("/api/v1/users/change-password")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("COMMON_VALIDATION"));

        verifyNoInteractions(userService);
    }

    @Test
    @DisplayName("POST /api/v1/users/change-password fails when current password is incorrect")
    void changePassword_CurrentPasswordIncorrect() throws Exception {
        doThrow(new BusinessException(UserErrorCode.USR_CURRENT_PASSWORD_INCORRECT))
                .when(userService).changePassword(eq(userId), any(ChangePasswordRequest.class));

        String requestJson = """
                {
                    "old_password": "WrongPassword123@",
                    "new_password": "NewPassword123@"
                }
                """;

        mockMvc.perform(post("/api/v1/users/change-password")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_CURRENT_PASSWORD_INCORRECT"));
    }

    @Test
    @DisplayName("POST /api/v1/users/change-password fails when new password is the same as old password")
    void changePassword_PasswordSameAsOld() throws Exception {
        doThrow(new BusinessException(UserErrorCode.USR_PASSWORD_SAME_AS_OLD))
                .when(userService).changePassword(eq(userId), any(ChangePasswordRequest.class));

        String requestJson = """
                {
                    "old_password": "SamePassword123@",
                    "new_password": "SamePassword123@"
                }
                """;

        mockMvc.perform(post("/api/v1/users/change-password")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("USR_PASSWORD_SAME_AS_OLD"));
    }

    @Test
    @DisplayName("GET /api/v1/users/{id}/store successfully returns seller and store info")
    void getSellerStore_Success() throws Exception {
        UUID sellerId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();
        SellerStoreResponse res = new SellerStoreResponse(
                new SellerStoreResponse.SellerDto(sellerId, "Khanh Van", "https://example.com/avatar.jpg"),
                new SellerStoreResponse.StoreDto(storeId, "Khanh Van Store", 4.8, 120L)
        );

        when(userService.getSellerStore(sellerId)).thenReturn(res);

        mockMvc.perform(get("/api/v1/users/" + sellerId + "/store"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.seller.id").value(sellerId.toString()))
                .andExpect(jsonPath("$.data.seller.name").value("Khanh Van"))
                .andExpect(jsonPath("$.data.seller.avatar").value("https://example.com/avatar.jpg"))
                .andExpect(jsonPath("$.data.store.id").value(storeId.toString()))
                .andExpect(jsonPath("$.data.store.name").value("Khanh Van Store"))
                .andExpect(jsonPath("$.data.store.averageRating").value(4.8))
                .andExpect(jsonPath("$.data.store.totalReviews").value(120));
    }
}
