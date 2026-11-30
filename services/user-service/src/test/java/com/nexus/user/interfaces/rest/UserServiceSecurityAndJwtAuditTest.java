package com.nexus.user.interfaces.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.common.api.GlobalExceptionHandler;
import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.TokenResponse;
import com.nexus.user.application.dto.WalletEscrowResponse;
import com.nexus.user.application.dto.WalletResponse;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.application.port.AdminAuctionReferencePort;
import com.nexus.user.application.service.ReputationService;
import com.nexus.user.application.service.SupportTicketService;
import com.nexus.user.application.service.UserAddressService;
import com.nexus.user.application.service.UserPermissionService;
import com.nexus.user.application.service.UserService;
import com.nexus.user.application.service.WalletService;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.gateway.vnpay.VnPayProperties;
import com.nexus.user.infrastructure.security.InternalTokenAuthenticationFilter;
import com.nexus.user.infrastructure.security.JwtIssuerImpl;
import com.nexus.user.infrastructure.security.SecurityConfig;
import com.nexus.user.infrastructure.persistence.WalletTransactionJpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.ArrayList;
import java.util.List;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.math.BigDecimal;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Security audit test suite covering:
 * - Work Package D: Internal API authentication (INT-004..INT-012) & fail-closed prod validation
 * - Work Package E: IDOR & RBAC across wallets, seller wallet, admin routes
 * - Work Package F: Real RS256 JWT signature/expiry/key-mismatch/tampered-claim rejection & public JWKS safety
 */
@WebMvcTest(controllers = {
        InternalUserController.class,
        WalletController.class,
        SellerWalletController.class,
        UserController.class,
        UserAddressController.class,
        AdminUserController.class,
        AdminAuctionIncidentController.class,
        AdminAuctionWalletController.class,
        JwkSetController.class
})
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class UserServiceSecurityAndJwtAuditTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private WalletService walletService;

    @MockBean
    private ReputationService reputationService;

    @MockBean
    private UserService userService;

    @MockBean
    private UserAddressService userAddressService;

    @MockBean
    private UserPermissionService userPermissionService;

    @MockBean
    private VnPayProperties vnPayProperties;

    @MockBean
    private SupportTicketService supportTickets;
    @MockBean
    private AdminAuctionReferencePort auctionReference;
    @MockBean
    private WalletTransactionJpaRepository walletTransactions;

    @Test
    void auctionIncidentsAndWalletAreAdminOnlyAndUnknownAuctionCannotCreateIncident() throws Exception {
        UUID auctionId = UUID.randomUUID();
        String buyerJwt = issueToken(UUID.randomUUID(), "BUYER", Instant.now().plusSeconds(600));
        String sellerJwt = issueToken(UUID.randomUUID(), "SELLER", Instant.now().plusSeconds(600));
        String adminJwt = issueToken(UUID.randomUUID(), "ADMIN", Instant.now().plusSeconds(600));
        String incidentUrl = "/api/v1/admin/tickets/auction-incidents/" + auctionId;
        String walletUrl = "/api/v1/admin/auction-wallet/" + auctionId;
        String body = """
                {"requestId":"%s","type":"BIDDING","priority":"HIGH","subject":"Review bid","description":"Suspicious bid"}
                """.formatted(UUID.randomUUID());

        mockMvc.perform(post(incidentUrl).header("Authorization", "Bearer " + buyerJwt)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(walletUrl).header("Authorization", "Bearer " + sellerJwt))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(incidentUrl).header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("AUCTION_NOT_FOUND"));
        verify(supportTickets, never()).reportAuctionIncident(any(), any(), any());

        when(walletTransactions.findAuctionWalletEntries(auctionId.toString())).thenReturn(List.of());
        mockMvc.perform(get(walletUrl).header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isArray());
    }

    // -------------------------------------------------------------------------
    // Group D — Internal API Direct Service Authentication & Fail-Closed
    // -------------------------------------------------------------------------

    @Test
    void internalWalletEndpointsRejectMissingInvalidTokensAndClientJwtsWithNoSideEffects() throws Exception {
        UUID buyerId = UUID.randomUUID();
        String buyerJwt = issueToken(buyerId, "BUYER", Instant.now().plusSeconds(600));
        String sellerJwt = issueToken(UUID.randomUUID(), "SELLER", Instant.now().plusSeconds(600));
        String adminJwt = issueToken(UUID.randomUUID(), "ADMIN", Instant.now().plusSeconds(600));

        String escrowBody = """
                {"userId":"%s","operation":"CREDIT_SELLER","amount":500000,"referenceId":"ATTACK-1"}
                """.formatted(buyerId);

        // INT-004: Missing token -> 401
        mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(escrowBody))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USR_INVALID_INTERNAL_TOKEN"));

        // INT-005: Empty token -> 401
        mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                        .header("X-Internal-Token", "")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(escrowBody))
                .andExpect(status().isUnauthorized());

        // INT-006: Wrong token -> 401
        mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                        .header("X-Internal-Token", "wrong-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(escrowBody))
                .andExpect(status().isUnauthorized());

        // INT-007/008/009: BUYER, SELLER, ADMIN JWTs without internal token -> 401
        for (String jwt : new String[]{buyerJwt, sellerJwt, adminJwt}) {
            mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                            .header("Authorization", "Bearer " + jwt)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(escrowBody))
                    .andExpect(status().isUnauthorized());
        }

        // INT-012: Denied requests never invoke walletService
        verify(walletService, never()).processEscrowOperation(any());

        // INT-011: Fail-closed in prod profile with default or blank internal token
        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                InternalTokenAuthenticationFilter.validateProdConfiguration(prodEnv, InternalTokenAuthenticationFilter.DEFAULT_LOCAL_TOKEN))
                .isInstanceOf(IllegalStateException.class);
    }

    // -------------------------------------------------------------------------
    // Group E — IDOR & RBAC
    // -------------------------------------------------------------------------

    @Test
    void rbacAndIdorBoundariesEnforcedAcrossAdminSellerAndVnpayVerifyEndpoints() throws Exception {
        UUID buyerA = UUID.randomUUID();
        UUID sellerA = UUID.randomUUID();
        String buyerJwt = issueToken(buyerA, "BUYER", Instant.now().plusSeconds(600));
        String sellerJwt = issueToken(sellerA, "SELLER", Instant.now().plusSeconds(600));

        // SEC-018: Anonymous on protected wallet endpoint -> 401
        mockMvc.perform(get("/api/v1/wallets/me"))
                .andExpect(status().isUnauthorized());

        // SEC-014 & SEC-017: BUYER and SELLER denied on /api/v1/admin/** -> 403
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + sellerJwt))
                .andExpect(status().isForbidden());

        // SEC-016: BUYER denied on /api/v1/seller/wallet -> 403
        mockMvc.perform(get("/api/v1/seller/wallet")
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isForbidden());

        // SEC-001: BUYER reads own wallet -> 200
        when(walletService.getWalletByType(buyerA, "BUYER")).thenReturn(
                new WalletResponse(UUID.randomUUID(), buyerA, null, "BUYER", "VND",
                        new BigDecimal("100000"), BigDecimal.ZERO, new BigDecimal("100000"), "ACTIVE", Instant.now(), Instant.now()));
        mockMvc.perform(get("/api/v1/wallets/me/BUYER")
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value(buyerA.toString()));

        // SEC-002 (DEF-04): Buyer A attempting to verify Buyer B's VNPay top-up -> 403 FORBIDDEN
        when(walletService.verifyVnpayReturn(eq(buyerA), any()))
                .thenThrow(new BusinessException(UserErrorCode.USR_FORBIDDEN, "Top-up transaction does not belong to authenticated user"));
        mockMvc.perform(post("/api/v1/wallets/top-up/vnpay-verify")
                        .header("Authorization", "Bearer " + buyerJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"vnp_TxnRef\":\"TOPUP_OTHER_USER\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false));
    }

    // -------------------------------------------------------------------------
    // Group F — JWT / JWKS Security
    // -------------------------------------------------------------------------

    @Test
    void jwtValidationRejectsMalformedExpiredUnknownKeyAndJwksExposesOnlyPublicMaterial() throws Exception {
        UUID buyerA = UUID.randomUUID();

        // JWT-003: Malformed JWT -> 401
        mockMvc.perform(get("/api/v1/wallets/me")
                        .header("Authorization", "Bearer not.a.valid.jwt"))
                .andExpect(status().isUnauthorized());

        // JWT-005: Expired JWT -> 401
        String expiredJwt = issueToken(buyerA, "BUYER", Instant.now().minusSeconds(120));
        mockMvc.perform(get("/api/v1/wallets/me")
                        .header("Authorization", "Bearer " + expiredJwt))
                .andExpect(status().isUnauthorized());

        // JWT-004 & JWT-011: JWT signed with unknown/attacker RSA key -> 401
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair attackerPair = kpg.generateKeyPair();
        SignedJWT forged = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("attacker-kid").build(),
                new JWTClaimsSet.Builder()
                        .subject(buyerA.toString())
                        .claim("role", "ADMIN")
                        .issueTime(new Date())
                        .expirationTime(Date.from(Instant.now().plusSeconds(600)))
                        .build()
        );
        forged.sign(new RSASSASigner((RSAPrivateKey) attackerPair.getPrivate()));
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + forged.serialize()))
                .andExpect(status().isUnauthorized());

        // JWT-013: /.well-known/jwks.json exposes ONLY public RSA parameters (n, e) and NO private parameters (d, p, q, dp, dq, qi)
        String jwksBody = mockMvc.perform(get("/.well-known/jwks.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                .andExpect(jsonPath("$.keys[0].n").exists())
                .andExpect(jsonPath("$.keys[0].e").exists())
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertThat(jwksBody).doesNotContain("\"d\":", "\"p\":", "\"q\":", "\"dp\":", "\"dq\":", "\"qi\":");
    }

    // -------------------------------------------------------------------------
    // Gate E — Extended IDOR (wallet history, profile, addresses) & Positive Controls
    // -------------------------------------------------------------------------

    @Test
    void extendedIdorAndAuthorizedPositiveControlsEnforced() throws Exception {
        UUID buyerA = UUID.randomUUID();
        UUID buyerBAddressId = UUID.randomUUID();
        UUID sellerA = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();

        String buyerJwt = issueToken(buyerA, "BUYER", Instant.now().plusSeconds(600));
        String sellerJwt = issueToken(sellerA, "SELLER", Instant.now().plusSeconds(600));
        String adminJwt = issueToken(adminId, "ADMIN", Instant.now().plusSeconds(600));

        // SEC-003: Wallet history always scopes to authenticated JWT subject (buyerA)
        when(walletService.getWalletTransactions(eq(buyerA), eq("BUYER"), any())).thenReturn(Page.empty());
        mockMvc.perform(get("/api/v1/wallets/me/BUYER/transactions")
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isOk());
        verify(walletService).getWalletTransactions(eq(buyerA), eq("BUYER"), any());

        // SEC-005 / SEC-006 / SEC-007: Profile read & update always scope strictly to authenticated JWT subject (buyerA)
        when(userService.getProfile(buyerA)).thenReturn(new com.nexus.user.application.dto.UserProfileResponse(
                buyerA, "Buyer A", "buyer-a@nexus.test", null, null, null, null, null, "BUYER", 100, 0, 0));
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(buyerA.toString()));
        verify(userService).getProfile(buyerA);

        // SEC-008 & SEC-009: Buyer A accessing/deleting Buyer B's address -> 404 anti-enumeration, zero exposure/mutation
        when(userAddressService.getAddressById(buyerA, buyerBAddressId))
                .thenThrow(new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND));
        mockMvc.perform(get("/api/v1/users/addresses/{id}", buyerBAddressId)
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        org.mockito.Mockito.doThrow(new BusinessException(UserErrorCode.USR_ADDRESS_NOT_FOUND))
                .when(userAddressService).deleteAddress(buyerA, buyerBAddressId);
        mockMvc.perform(delete("/api/v1/users/addresses/{id}", buyerBAddressId)
                        .header("Authorization", "Bearer " + buyerJwt))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        // Positive control: SELLER reads own seller wallet -> 200
        when(walletService.getWalletByType(sellerA, "SELLER")).thenReturn(
                new WalletResponse(UUID.randomUUID(), sellerA, null, "SELLER", "VND",
                        new BigDecimal("250000"), BigDecimal.ZERO, new BigDecimal("250000"), "ACTIVE", Instant.now(), Instant.now()));
        mockMvc.perform(get("/api/v1/seller/wallet")
                        .header("Authorization", "Bearer " + sellerJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.type").value("SELLER"));

        // Positive control: ADMIN reads /api/v1/admin/users -> 200
        when(userService.searchUsers(org.mockito.ArgumentMatchers.anyInt(), org.mockito.ArgumentMatchers.anyInt(), any()))
                .thenReturn(new com.nexus.user.application.dto.AdminUserPageResponse(
                        List.of(), new com.nexus.user.application.dto.PaginationResponse(1, 20, 0L, 0)));
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk());

        // INT-010: Valid internal token on /api/v1/internal/wallets/escrow -> 200
        when(walletService.processEscrowOperation(any())).thenReturn(WalletEscrowResponse.builder()
                .transactionId(UUID.randomUUID())
                .walletId(UUID.randomUUID())
                .userId(buyerA)
                .walletType("BUYER")
                .operation("HOLD_BUYER")
                .referenceId("INT-VALID-1")
                .referenceType("ESCROW_HOLD")
                .amount(new BigDecimal("100000"))
                .balanceBefore(new BigDecimal("500000"))
                .balanceAfter(new BigDecimal("500000"))
                .holdBalance(new BigDecimal("100000"))
                .availableBalance(new BigDecimal("400000"))
                .status("COMPLETED")
                .idempotentReplay(false)
                .processedAt(Instant.now())
                .build());
        mockMvc.perform(post("/api/v1/internal/wallets/escrow")
                        .header("X-Internal-Token", InternalTokenAuthenticationFilter.DEFAULT_LOCAL_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"" + buyerA + "\",\"operation\":\"HOLD_BUYER\",\"amount\":100000,\"referenceId\":\"INT-VALID-1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    // -------------------------------------------------------------------------
    // Gate F (DEF-06) — Single-Use Refresh Token Rotation & Concurrency Safety
    // -------------------------------------------------------------------------

    @Test
    @SuppressWarnings("unchecked")
    void refreshTokenRotationRejectsReusedTokenAndAllowsExactlyOneConcurrentRefresh() throws Exception {
        StringRedisTemplate mockRedis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> mockOps = mock(ValueOperations.class);
        when(mockRedis.opsForValue()).thenReturn(mockOps);
        when(mockOps.getAndDelete(any())).thenReturn(null);
        when(mockOps.get(any())).thenReturn(null);

        UserRepository mockUserRepo = mock(UserRepository.class);
        UUID userId = UUID.randomUUID();
        User activeUser = User.builder()
                .id(userId)
                .email("rotate@nexus.test")
                .fullName("Rotate User")
                .role("BUYER")
                .active(true)
                .build();
        when(mockUserRepo.findById(userId)).thenReturn(Optional.of(activeUser));

        JwtIssuerImpl issuer = new JwtIssuerImpl(jwtEncoder, mockRedis, mockUserRepo);
        org.springframework.test.util.ReflectionTestUtils.setField(issuer, "accessTokenTtlSeconds", 1800L);
        TokenResponse initial = issuer.issue(activeUser);

        // Concurrent refresh with same single-use token -> EXACTLY 1 succeeds, 4 rejected
        ExecutorService pool = Executors.newFixedThreadPool(5);
        CountDownLatch gate = new CountDownLatch(1);
        AtomicInteger succeeded = new AtomicInteger();
        AtomicInteger rejected = new AtomicInteger();
        List<TokenResponse> rotated = java.util.Collections.synchronizedList(new ArrayList<>());

        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            futures.add(pool.submit(() -> {
                try {
                    gate.await();
                    TokenResponse next = issuer.refresh(initial.refreshToken());
                    rotated.add(next);
                    succeeded.incrementAndGet();
                } catch (BusinessException ex) {
                    rejected.incrementAndGet();
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                }
            }));
        }
        gate.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        pool.shutdown();

        assertThat(succeeded.get()).isEqualTo(1);
        assertThat(rejected.get()).isEqualTo(4);

        // Newly issued refresh token IS accepted on subsequent refresh
        TokenResponse third = issuer.refresh(rotated.get(0).refreshToken());
        assertThat(third.accessToken()).isNotBlank();
        assertThat(third.refreshToken()).isNotEqualTo(rotated.get(0).refreshToken());
    }

    private String issueToken(UUID userId, String role, Instant expiresAt) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("nexus-user-service")
                .issuedAt(Instant.now().minusSeconds(300))
                .expiresAt(expiresAt)
                .subject(userId.toString())
                .claim("role", role)
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(SignatureAlgorithm.RS256).build(), claims))
                .getTokenValue();
    }
}
