package com.nexus.user.interfaces.rest;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.user.application.dto.UserPaymentMethodRequest;
import com.nexus.user.application.dto.UserPaymentMethodResponse;
import com.nexus.user.application.service.UserPaymentMethodService;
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
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UserPaymentMethodControllerTest {

    private MockMvc mockMvc;

    @Mock
    private UserPaymentMethodService userPaymentMethodService;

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

        UserPaymentMethodController controller = new UserPaymentMethodController(userPaymentMethodService);
        mockMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("GET /api/v1/users/payment-methods returns user's saved bank accounts")
    void getPaymentMethods_Success() throws Exception {
        UUID pmId = UUID.randomUUID();
        UserPaymentMethodResponse pm = new UserPaymentMethodResponse(
                pmId,
                userId,
                "BANK_ACCOUNT",
                "Tài khoản nhận hoàn cọc",
                "VCB",
                "Vietcombank",
                "1029384756",
                "•••• •••• 4756",
                "NGUYEN VAN A",
                "Chi nhánh Sở Giao Dịch",
                "https://img.vietqr.io/image/VCB-1029384756-compact2.png?accountName=NGUYEN+VAN+A",
                true,
                true,
                Instant.now(),
                Instant.now()
        );

        when(userPaymentMethodService.getPaymentMethods(userId)).thenReturn(List.of(pm));

        mockMvc.perform(get("/api/v1/users/payment-methods").principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].bankCode").value("VCB"))
                .andExpect(jsonPath("$.data[0].accountNumber").value("1029384756"))
                .andExpect(jsonPath("$.data[0].accountHolderName").value("NGUYEN VAN A"))
                .andExpect(jsonPath("$.data[0].isDefault").value(true));
    }

    @Test
    @DisplayName("POST /api/v1/users/payment-methods creates a bank account and returns 201 Created")
    void createPaymentMethod_Success() throws Exception {
        UUID pmId = UUID.randomUUID();
        UserPaymentMethodResponse saved = new UserPaymentMethodResponse(
                pmId,
                userId,
                "BANK_ACCOUNT",
                "Tài khoản nhận giải ngân",
                "TCB",
                "Techcombank",
                "1903847561",
                "•••• •••• 7561",
                "NGUYEN VAN A",
                "Chi nhánh Sài Gòn",
                "https://img.vietqr.io/image/TCB-1903847561-compact2.png?accountName=NGUYEN+VAN+A",
                true,
                true,
                Instant.now(),
                Instant.now()
        );

        when(userPaymentMethodService.createPaymentMethod(eq(userId), any(UserPaymentMethodRequest.class)))
                .thenReturn(saved);

        String payload = """
                {
                    "label": "Tài khoản nhận giải ngân",
                    "bankCode": "TCB",
                    "bankName": "Techcombank",
                    "accountNumber": "1903847561",
                    "accountHolderName": "Nguyen Van A",
                    "branchName": "Chi nhánh Sài Gòn",
                    "isDefault": true
                }
                """;

        mockMvc.perform(post("/api/v1/users/payment-methods")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.id").value(pmId.toString()))
                .andExpect(jsonPath("$.data.bankCode").value("TCB"))
                .andExpect(jsonPath("$.data.accountHolderName").value("NGUYEN VAN A"));
    }

    @Test
    @DisplayName("DELETE /api/v1/users/payment-methods/{id} deletes payment method")
    void deletePaymentMethod_Success() throws Exception {
        UUID pmId = UUID.randomUUID();
        doNothing().when(userPaymentMethodService).deletePaymentMethod(userId, pmId);

        mockMvc.perform(delete("/api/v1/users/payment-methods/{id}", pmId).principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }
}

