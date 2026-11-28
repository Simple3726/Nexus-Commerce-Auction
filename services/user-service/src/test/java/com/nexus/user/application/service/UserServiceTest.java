package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private DomainEventPublisher eventPublisher;

    @Mock
    private org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;

    @Mock
    private com.nexus.user.infrastructure.persistence.StoreJpaRepository storeRepository;

    @Mock
    private com.nexus.user.application.port.UserReviewRepository reviewRepository;

    @InjectMocks
    private UserServiceImpl userService;

    private User sampleUser;
    private UUID sampleUserId;
    private UUID adminId;

    @BeforeEach
    void setUp() {
        sampleUserId = UUID.randomUUID();
        adminId = UUID.randomUUID();

        sampleUser = User.builder()
                .id(sampleUserId)
                .fullName("Alex Vance")
                .email("alex@vance.ch")
                .phone("0901234567")
                .role("BUYER")
                .status("ACTIVE")
                .reputationScore(98)
                .auctionsWon(2)
                .totalTx(15)
                .active(true)
                .build();
    }

    @Test
    @DisplayName("UC-US-06: View user profile successfully")
    void getProfile_success() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));

        UserProfileResponse res = userService.getProfile(sampleUserId);

        assertNotNull(res);
        assertEquals("Alex Vance", res.fullName());
        assertEquals(98, res.trustScore());
    }

    @Test
    @DisplayName("UC-US-06: View non-existent profile throws USR_USER_NOT_FOUND")
    void getProfile_notFound_throwsException() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.getProfile(sampleUserId));
        assertEquals(UserErrorCode.USR_USER_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-03: Update user profile successfully and publish Outbox event")
    void updateProfile_success() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));

        UpdateProfileRequest req = new UpdateProfileRequest("Alex Vance Updated", "MALE", "123 Street", LocalDate.of(1995, 5, 20), null);
        IdResponse res = userService.updateProfile(sampleUserId, req);

        assertEquals(sampleUserId, res.id());
        assertEquals("Alex Vance Updated", sampleUser.getFullName());
        assertEquals("123 Street", sampleUser.getAddress());
        verify(userRepository).save(sampleUser);
        verify(eventPublisher).publish(eq("USER"), eq(sampleUserId.toString()), eq("user.updated.v1"), any());
    }

    @Test
    @DisplayName("UC-US-03: Update profile with existing email throws USR_EMAIL_ALREADY_EXISTS")
    void updateProfile_duplicateEmail_throwsException() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));
        when(userRepository.existsByEmail("exist@email.com")).thenReturn(true);

        UpdateProfileRequest req = new UpdateProfileRequest(null, null, null, null, "exist@email.com");

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.updateProfile(sampleUserId, req));
        assertEquals(UserErrorCode.USR_EMAIL_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("UC-US-04: Search users list with pagination")
    void searchUsers_success() {
        Page<User> page = new PageImpl<>(List.of(sampleUser));
        when(userRepository.searchUsers(eq("alex"), any(Pageable.class))).thenReturn(page);

        AdminUserPageResponse res = userService.searchUsers(1, 20, "alex");

        assertNotNull(res);
        assertEquals(1, res.items().size());
        assertEquals("Alex Vance", res.items().get(0).fullName());
        assertEquals(1, res.pagination().total());
    }

    @Test
    @DisplayName("UC-US-05 / Q8a: Admin cannot delete their own account")
    void softDeleteUser_deleteSelf_throwsException() {
        BusinessException ex = assertThrows(BusinessException.class, () -> userService.softDeleteUser(adminId, adminId));
        assertEquals(UserErrorCode.USR_CANNOT_DELETE_SELF, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-05 / Q8a: Cannot delete the last remaining Administrator")
    void softDeleteUser_lastAdmin_throwsException() {
        User lastAdmin = User.builder()
                .id(sampleUserId)
                .role("ADMIN")
                .status("ACTIVE")
                .build();

        when(userRepository.findById(sampleUserId)).thenReturn(Optional.of(lastAdmin));
        when(userRepository.countActiveAdmins()).thenReturn(1L);

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.softDeleteUser(adminId, sampleUserId));
        assertEquals(UserErrorCode.USR_CANNOT_REMOVE_LAST_ADMIN, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-05: Soft delete user successfully and publish Outbox event")
    void softDeleteUser_success() {
        when(userRepository.findById(sampleUserId)).thenReturn(Optional.of(sampleUser));

        userService.softDeleteUser(adminId, sampleUserId);

        assertTrue(sampleUser.isDeleted());
        assertFalse(sampleUser.getActive());
        assertEquals("DELETED", sampleUser.getStatus());
        verify(userRepository).save(sampleUser);
        verify(eventPublisher).publish(eq("USER"), eq(sampleUserId.toString()), eq("user.deleted.v1"), any());
    }

    // ─────────────────────────────────────────────────────────────────────────
    // CHANGE PASSWORD TESTS – UC-US-07, USR-WF-06
    // ─────────────────────────────────────────────────────────────────────────
    @Test
    @DisplayName("UC-US-07: Confirmation password does not match -> USR_CONFIRM_PASSWORD_MISMATCH")
    void changePassword_confirmMismatch_throwsException() {
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPass123@", "NewPass123@", "DifferentPass123@"
        );

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userService.changePassword(sampleUserId, request));
        assertEquals(UserErrorCode.USR_CONFIRM_PASSWORD_MISMATCH, ex.getErrorCode());
        verifyNoInteractions(userRepository);
    }

    @Test
    @DisplayName("UC-US-07: User not found -> USR_USER_NOT_FOUND")
    void changePassword_userNotFound_throwsException() {
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPass123@", "NewPass123@", "NewPass123@"
        );
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userService.changePassword(sampleUserId, request));
        assertEquals(UserErrorCode.USR_USER_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-07: Current password incorrect -> USR_CURRENT_PASSWORD_INCORRECT")
    void changePassword_currentPasswordIncorrect_throwsException() {
        sampleUser.setPasswordHash("$2a$10$hashedOldPassword");
        ChangePasswordRequest request = new ChangePasswordRequest(
                "WrongOldPass@", "NewPass123@", "NewPass123@"
        );

        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));
        when(passwordEncoder.matches("WrongOldPass@", "$2a$10$hashedOldPassword")).thenReturn(false);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userService.changePassword(sampleUserId, request));
        assertEquals(UserErrorCode.USR_CURRENT_PASSWORD_INCORRECT, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("UC-US-07: New password is the same as old password -> USR_PASSWORD_SAME_AS_OLD")
    void changePassword_sameAsOldPassword_throwsException() {
        sampleUser.setPasswordHash("$2a$10$hashedOldPassword");
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPass123@", "OldPass123@", "OldPass123@"
        );

        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));
        when(passwordEncoder.matches("OldPass123@", "$2a$10$hashedOldPassword")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class,
                () -> userService.changePassword(sampleUserId, request));
        assertEquals(UserErrorCode.USR_PASSWORD_SAME_AS_OLD, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("UC-US-07: Change password successfully and publish Domain Event")
    void changePassword_success() {
        sampleUser.setPasswordHash("$2a$10$hashedOldPassword");
        ChangePasswordRequest request = new ChangePasswordRequest(
                "OldPass123@", "NewPass123@", "NewPass123@"
        );

        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));
        when(passwordEncoder.matches("OldPass123@", "$2a$10$hashedOldPassword")).thenReturn(true);
        when(passwordEncoder.matches("NewPass123@", "$2a$10$hashedOldPassword")).thenReturn(false);
        when(passwordEncoder.encode("NewPass123@")).thenReturn("$2a$10$hashedNewPassword");

        userService.changePassword(sampleUserId, request);

        assertEquals("$2a$10$hashedNewPassword", sampleUser.getPasswordHash());
        verify(userRepository).save(sampleUser);
        verify(eventPublisher).publish(eq("USER"), eq(sampleUserId.toString()), eq("user.password-changed.v1"), any());
    }

    @Test
    @DisplayName("Admin createUser: Success with default BUYER role and publish Outbox event")
    void createUser_success_defaultRole() {
        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "New Buyer",
                "buyer@nexus.test",
                null,
                "Password123@",
                null,
                null,
                "MALE",
                "123 Street",
                LocalDate.of(1998, 3, 15),
                null
        );

        when(userRepository.existsByEmail("buyer@nexus.test")).thenReturn(false);
        when(passwordEncoder.encode("Password123@")).thenReturn("$2a$10$encodedPassword");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });

        IdResponse res = userService.createUser(adminId, req);

        assertNotNull(res);
        assertNotNull(res.id());
        verify(userRepository).save(argThat(user ->
                "buyer@nexus.test".equals(user.getEmail()) &&
                "BUYER".equals(user.getRole()) &&
                "ACTIVE".equals(user.getStatus()) &&
                Boolean.TRUE.equals(user.getActive()) &&
                "$2a$10$encodedPassword".equals(user.getPasswordHash())
        ));
        verify(eventPublisher).publish(eq("USER"), eq(res.id().toString()), eq("user.registered.v1"), any());
    }

    @Test
    @DisplayName("Admin createUser: Success with ADMIN role and custom status")
    void createUser_success_adminRole() {
        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "Super Admin",
                "admin2@nexus.test",
                "0987654321",
                "AdminSecure123@",
                "ADMIN",
                "ACTIVE",
                null,
                null,
                null,
                null
        );

        when(userRepository.existsByEmail("admin2@nexus.test")).thenReturn(false);
        when(userRepository.existsByPhone("0987654321")).thenReturn(false);
        when(passwordEncoder.encode("AdminSecure123@")).thenReturn("$2a$10$adminHash");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });

        IdResponse res = userService.createUser(adminId, req);

        assertNotNull(res);
        verify(userRepository).save(argThat(user ->
                "admin2@nexus.test".equals(user.getEmail()) &&
                "0987654321".equals(user.getPhone()) &&
                "ADMIN".equals(user.getRole()) &&
                "ACTIVE".equals(user.getStatus())
        ));
        verify(eventPublisher).publish(eq("USER"), eq(res.id().toString()), eq("user.registered.v1"), any());
    }

    @Test
    @DisplayName("Admin createUser: Duplicate email throws USR_EMAIL_ALREADY_EXISTS")
    void createUser_duplicateEmail_throwsException() {
        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "Duplicate Email",
                "existing@nexus.test",
                null,
                "Password123@",
                "BUYER",
                "ACTIVE",
                null,
                null,
                null,
                null
        );

        when(userRepository.existsByEmail("existing@nexus.test")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.createUser(adminId, req));
        assertEquals(UserErrorCode.USR_EMAIL_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).save(any());
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Admin createUser: Duplicate phone throws USR_PHONE_ALREADY_EXISTS")
    void createUser_duplicatePhone_throwsException() {
        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "Duplicate Phone",
                "new@nexus.test",
                "0901234567",
                "Password123@",
                "BUYER",
                "ACTIVE",
                null,
                null,
                null,
                null
        );

        when(userRepository.existsByEmail("new@nexus.test")).thenReturn(false);
        when(userRepository.existsByPhone("0901234567")).thenReturn(true);

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.createUser(adminId, req));
        assertEquals(UserErrorCode.USR_PHONE_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).save(any());
        verify(eventPublisher, never()).publish(any(), any(), any(), any());
    }

    @Test
    @DisplayName("Admin createUser: Invalid role throws USR_ROLE_NOT_FOUND")
    void createUser_invalidRole_throwsException() {
        AdminCreateUserRequest req = new AdminCreateUserRequest(
                "Invalid Role",
                "new@nexus.test",
                null,
                "Password123@",
                "SUPER_GOD",
                "ACTIVE",
                null,
                null,
                null,
                null
        );

        when(userRepository.existsByEmail("new@nexus.test")).thenReturn(false);

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.createUser(adminId, req));
        assertEquals(UserErrorCode.USR_ROLE_NOT_FOUND, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("getSellerStore: Successfully returns seller and store info")
    void getSellerStore_success() {
        UUID sellerId = UUID.randomUUID();
        UUID storeId = UUID.randomUUID();
        User seller = User.builder()
                .id(sellerId)
                .fullName("Khanh Van")
                .avatarUrl("https://example.com/avatar.jpg")
                .role("SELLER")
                .status("ACTIVE")
                .build();

        com.nexus.user.infrastructure.persistence.StoreJpaEntity store = com.nexus.user.infrastructure.persistence.StoreJpaEntity.builder()
                .id(storeId)
                .sellerId(sellerId)
                .name("Khanh Van Store")
                .status("ACTIVE")
                .rating(java.math.BigDecimal.valueOf(4.8))
                .build();

        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.of(seller));
        when(storeRepository.findBySellerId(sellerId)).thenReturn(Optional.of(store));
        when(reviewRepository.calculateAverageScore(sellerId)).thenReturn(4.8);
        when(reviewRepository.countByTargetUser(sellerId)).thenReturn(120L);

        SellerStoreResponse res = userService.getSellerStore(sellerId);

        assertNotNull(res);
        assertEquals(sellerId, res.seller().id());
        assertEquals("Khanh Van", res.seller().name());
        assertEquals("https://example.com/avatar.jpg", res.seller().avatar());
        assertEquals(storeId, res.store().id());
        assertEquals("Khanh Van Store", res.store().name());
        assertEquals(4.8, res.store().averageRating());
        assertEquals(120L, res.store().totalReviews());
    }

    @Test
    @DisplayName("getSellerStore: User not found throws USR_USER_NOT_FOUND")
    void getSellerStore_userNotFound() {
        UUID sellerId = UUID.randomUUID();
        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.getSellerStore(sellerId));
        assertEquals(UserErrorCode.USR_USER_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getSellerStore: Store not found throws USR_STORE_NOT_FOUND")
    void getSellerStore_storeNotFound() {
        UUID sellerId = UUID.randomUUID();
        User seller = User.builder().id(sellerId).fullName("Khanh Van").role("SELLER").status("ACTIVE").build();

        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.of(seller));
        when(storeRepository.findBySellerId(sellerId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.getSellerStore(sellerId));
        assertEquals(UserErrorCode.USR_STORE_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getSellerStore: Suspended store throws USR_STORE_NOT_FOUND")
    void getSellerStore_storeSuspended() {
        UUID sellerId = UUID.randomUUID();
        User seller = User.builder().id(sellerId).fullName("Khanh Van").role("SELLER").status("ACTIVE").build();
        com.nexus.user.infrastructure.persistence.StoreJpaEntity store = com.nexus.user.infrastructure.persistence.StoreJpaEntity.builder()
                .id(UUID.randomUUID())
                .sellerId(sellerId)
                .name("Suspended Store")
                .status("SUSPENDED")
                .build();

        when(userRepository.findByIdNotDeleted(sellerId)).thenReturn(Optional.of(seller));
        when(storeRepository.findBySellerId(sellerId)).thenReturn(Optional.of(store));

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.getSellerStore(sellerId));
        assertEquals(UserErrorCode.USR_STORE_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("getUserById reconciles paid auction wins and live auction-service win/participation stats")
    void getUserById_reconcilesAuctionStatsAndWalletWins() {
        UUID syntheticUserId = UUID.randomUUID();
        User buyer = User.builder()
                .id(syntheticUserId)
                .fullName("Test Buyer")
                .email("buyer@example.test")
                .role("BUYER")
                .status("ACTIVE")
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .active(true)
                .build();

        var walletTxRepo = mock(com.nexus.user.infrastructure.persistence.WalletTransactionJpaRepository.class);
        var statsClient = mock(com.nexus.user.application.port.AuctionStatsClientPort.class);
        org.springframework.test.util.ReflectionTestUtils.setField(userService, "walletTransactionRepository", walletTxRepo);
        org.springframework.test.util.ReflectionTestUtils.setField(userService, "auctionStatsClient", statsClient);

        when(userRepository.findByIdNotDeleted(syntheticUserId)).thenReturn(Optional.of(buyer));
        when(walletTxRepo.countDistinctPaidAuctionOrdersByUserId(syntheticUserId)).thenReturn(1L);
        when(walletTxRepo.countDistinctPaidOrdersByUserId(syntheticUserId)).thenReturn(3L);
        when(statsClient.getUserAuctionStats(syntheticUserId)).thenReturn(Optional.of(
                new com.nexus.user.application.port.AuctionStatsClientPort.UserAuctionStatsSnapshot(
                        syntheticUserId, 2, 5, true
                )
        ));

        AdminUserDetailResponse detail = userService.getUserById(syntheticUserId);

        assertEquals(2, detail.auctionsWon());
        assertEquals(3, detail.totalTx());
        assertEquals(5, detail.totalAuctionsJoined());
        assertEquals(Boolean.TRUE, detail.auctionStatsAvailable());
    }

    @Test
    @DisplayName("getUserById distinguishes unreachable auction-service from legitimate zero wins")
    void getUserById_marksAuctionStatsUnavailableWhenDependencyFails() {
        UUID syntheticUserId = UUID.randomUUID();
        User buyer = User.builder()
                .id(syntheticUserId)
                .fullName("Test Buyer")
                .email("buyer@example.test")
                .role("BUYER")
                .status("ACTIVE")
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .active(true)
                .build();

        var walletTxRepo = mock(com.nexus.user.infrastructure.persistence.WalletTransactionJpaRepository.class);
        var statsClient = mock(com.nexus.user.application.port.AuctionStatsClientPort.class);
        org.springframework.test.util.ReflectionTestUtils.setField(userService, "walletTransactionRepository", walletTxRepo);
        org.springframework.test.util.ReflectionTestUtils.setField(userService, "auctionStatsClient", statsClient);

        when(userRepository.findByIdNotDeleted(syntheticUserId)).thenReturn(Optional.of(buyer));
        when(walletTxRepo.countDistinctPaidAuctionOrdersByUserId(syntheticUserId)).thenReturn(0L);
        when(walletTxRepo.countDistinctPaidOrdersByUserId(syntheticUserId)).thenReturn(0L);
        when(statsClient.getUserAuctionStats(syntheticUserId)).thenReturn(Optional.empty());

        AdminUserDetailResponse detail = userService.getUserById(syntheticUserId);

        assertEquals(0, detail.auctionsWon());
        assertNull(detail.totalAuctionsJoined());
        assertEquals(Boolean.FALSE, detail.auctionStatsAvailable());
    }
}
