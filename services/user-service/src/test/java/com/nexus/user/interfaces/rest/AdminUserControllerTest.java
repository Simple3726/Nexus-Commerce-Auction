package com.nexus.user.interfaces.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.service.UserService;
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
import java.util.Collections;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AdminUserControllerTest {

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    @Mock
    private UserService userService;

    private UUID adminId;
    private Authentication auth;

    @BeforeEach
    void setUp() {
        adminId = UUID.randomUUID();

        Jwt jwt = Jwt.withTokenValue("mock-access-token")
                .header("alg", "none")
                .claim("sub", adminId.toString())
                .claim("role", "ADMIN")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        auth = new JwtAuthenticationToken(jwt);

        AdminUserController controller = new AdminUserController(userService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/v1/admin/users: Successfully creates user account")
    void createUser_Success() throws Exception {
        UUID createdId = UUID.randomUUID();
        when(userService.createUser(eq(adminId), any(AdminCreateUserRequest.class)))
                .thenReturn(new IdResponse(createdId));

        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "Nguyen Admin Created",
                "created.user@nexus.test",
                "0912345678",
                "SecurePass123@",
                "SELLER",
                "ACTIVE",
                "FEMALE",
                "456 Le Loi, HCM",
                LocalDate.of(1995, 6, 20),
                "079195000123"
        );

        mockMvc.perform(post("/api/v1/admin/users")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("User created successfully"))
                .andExpect(jsonPath("$.data.id").value(createdId.toString()));

        verify(userService).createUser(eq(adminId), any(AdminCreateUserRequest.class));
    }

    @Test
    @DisplayName("POST /api/v1/admin/users: Validation failure on blank email and short password")
    void createUser_ValidationFailure() throws Exception {
        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "",
                "invalid-email",
                "invalid-phone",
                "short",
                "BUYER",
                "ACTIVE",
                null,
                null,
                null,
                null
        );

        mockMvc.perform(post("/api/v1/admin/users")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        verify(userService, never()).createUser(any(), any());
    }

    @Test
    @DisplayName("GET /api/v1/admin/users: Successfully returns paginated users")
    void listUsers_Success() throws Exception {
        AdminUserSummaryResponse summary = new AdminUserSummaryResponse(
                UUID.randomUUID(), "User One", "user1@test.com", "0900000001",
                "BUYER", "ACTIVE", 100, null, "MALE", "Hanoi", null
        );
        AdminUserPageResponse pageRes = new AdminUserPageResponse(
                Collections.singletonList(summary),
                new PaginationResponse(1, 20, 1L, 1)
        );
        when(userService.searchUsers(1, 20, null)).thenReturn(pageRes);

        mockMvc.perform(get("/api/v1/admin/users")
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].email").value("user1@test.com"));
    }

    @Test
    @DisplayName("GET /api/v1/admin/users/{id}: Successfully returns user details")
    void getUserDetail_Success() throws Exception {
        UUID targetId = UUID.randomUUID();
        AdminUserDetailResponse detail = new AdminUserDetailResponse(
                targetId, "Test Buyer", "buyer@example.test", "0900000002",
                "SELLER", "ACTIVE", 95, 5, 20, null, "FEMALE", "HCM", null,
                Instant.now(), Instant.now(), Collections.emptyList(), Collections.emptyList(),
                8, Boolean.TRUE
        );
        when(userService.getUserById(targetId)).thenReturn(detail);

        mockMvc.perform(get("/api/v1/admin/users/{id}", targetId)
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(targetId.toString()))
                .andExpect(jsonPath("$.data.auctions_won").value(5))
                .andExpect(jsonPath("$.data.total_auctions_joined").value(8))
                .andExpect(jsonPath("$.data.auction_stats_available").value(true));
    }

    @Test
    @DisplayName("PUT /api/v1/admin/users/{id}: Successfully updates user")
    void updateUser_Success() throws Exception {
        UUID targetId = UUID.randomUUID();
        AdminUpdateUserRequest req = new AdminUpdateUserRequest("SELLER", "SUSPENDED");

        mockMvc.perform(put("/api/v1/admin/users/{id}", targetId)
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("User updated successfully"));

        verify(userService).updateUser(eq(adminId), eq(targetId), any(AdminUpdateUserRequest.class));
    }

    @Test
    @DisplayName("DELETE /api/v1/admin/users/{id}: Successfully soft deletes user")
    void deleteUser_Success() throws Exception {
        UUID targetId = UUID.randomUUID();

        mockMvc.perform(delete("/api/v1/admin/users/{id}", targetId)
                        .principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("User soft deleted successfully"));

        verify(userService).softDeleteUser(eq(adminId), eq(targetId));
    }
}
