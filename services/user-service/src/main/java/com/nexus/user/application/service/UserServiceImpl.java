package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.common.logging.TraceIdFilter;
import com.nexus.user.application.dto.*;
import com.nexus.user.application.port.DomainEventPublisher;
import com.nexus.user.application.port.UserRepository;
import com.nexus.user.domain.event.UserPasswordChanged;
import com.nexus.user.domain.event.UserRegistered;
import com.nexus.user.domain.model.User;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import com.nexus.user.infrastructure.persistence.StoreJpaEntity;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final DomainEventPublisher eventPublisher;
    private final PasswordEncoder passwordEncoder;
    private final com.nexus.user.infrastructure.persistence.StoreJpaRepository storeRepository;
    private final com.nexus.user.application.port.UserReviewRepository reviewRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private UserAddressService userAddressService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private UserPaymentMethodService userPaymentMethodService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.user.infrastructure.persistence.StoreRegistrationJpaRepository storeRegistrationRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AdminAuditLogService auditLogService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private UserPermissionService userPermissionService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.user.domain.port.address.AddressVerificationService addressVerificationService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.user.infrastructure.persistence.WalletJpaRepository walletRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.user.infrastructure.persistence.WalletTransactionJpaRepository walletTransactionRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.nexus.user.application.port.AuctionStatsClientPort auctionStatsClient;

    private static String normalizeFreeTextAddress(String rawAddress) {
        if (rawAddress == null || rawAddress.isBlank()) {
            return null;
        }
        String collapsed = rawAddress.trim().replaceAll("\\s+", " ");
        return collapsed.length() > 255 ? collapsed.substring(0, 255) : collapsed;
    }

    private String resolveStoreName(User user) {
        if (user == null || user.getId() == null) return null;
        if (storeRepository != null) {
            var storeOpt = storeRepository.findBySellerId(user.getId());
            if (storeOpt.isPresent() && storeOpt.get().getName() != null && !storeOpt.get().getName().isBlank()) {
                return storeOpt.get().getName();
            }
        }
        if (storeRegistrationRepository != null) {
            var regOpt = storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(user.getId());
            if (regOpt.isPresent() && regOpt.get().getStoreName() != null && !regOpt.get().getStoreName().isBlank()) {
                return regOpt.get().getStoreName();
            }
        }
        return null;
    }

    @Override
    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(UUID userId) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        return toProfileResponse(user);
    }

    @Override
    @Transactional(readOnly = true)
    public PublicUserProfileResponse getPublicProfile(UUID userId) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        String resolvedStore = resolveStoreName(user);
        String storeName = resolvedStore != null && !resolvedStore.isBlank()
                ? resolvedStore
                : (user.getAlias() != null && !user.getAlias().isBlank() ? user.getAlias() : user.getFullName());
        ResolvedUserStats resolvedStats = resolveDetailedUserStats(user);

        return new PublicUserProfileResponse(
                user.getId(),
                user.getFullName(),
                storeName,
                user.getRole(),
                user.getReputationScore() != null ? user.getReputationScore() : 100,
                resolvedStats.totalTx(),
                resolvedStats.auctionsWon(),
                user.getAvatarUrl(),
                user.getBio(),
                user.getAlias()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public SellerStoreResponse getSellerStore(UUID sellerId) {
        User user = userRepository.findByIdNotDeleted(sellerId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        StoreJpaEntity store = storeRepository.findBySellerId(sellerId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_STORE_NOT_FOUND));

        if (!"ACTIVE".equalsIgnoreCase(store.getStatus())) {
            throw new BusinessException(UserErrorCode.USR_STORE_NOT_FOUND);
        }

        Double avgScore = reviewRepository != null ? reviewRepository.calculateAverageScore(sellerId) : null;
        Long totalReviews = reviewRepository != null ? reviewRepository.countByTargetUser(sellerId) : 0L;
        Double roundedAvg = avgScore != null
                ? BigDecimal.valueOf(avgScore).setScale(1, RoundingMode.HALF_UP).doubleValue()
                : (store.getRating() != null ? store.getRating().doubleValue() : null);

        String sellerName = (user.getFullName() != null && !user.getFullName().isBlank())
                ? user.getFullName()
                : (user.getAlias() != null && !user.getAlias().isBlank() ? user.getAlias() : "Seller");

        SellerStoreResponse.SellerDto sellerDto = new SellerStoreResponse.SellerDto(
                user.getId(),
                sellerName,
                user.getAvatarUrl()
        );

        SellerStoreResponse.StoreDto storeDto = new SellerStoreResponse.StoreDto(
                store.getId(),
                store.getName(),
                roundedAvg,
                totalReviews
        );

        return new SellerStoreResponse(sellerDto, storeDto);
    }

    @Override
    @Transactional
    public IdResponse updateProfile(UUID userId, UpdateProfileRequest request) {
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        if (request.email() != null && !request.email().isBlank() && !request.email().trim().equalsIgnoreCase(user.getEmail())) {
            String cleanEmail = request.email().trim().toLowerCase();
            if (userRepository.existsByEmail(cleanEmail)) {
                throw new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS);
            }
            user.setEmail(cleanEmail);
        }

        if (request.fullName() != null && !request.fullName().isBlank()) {
            user.setFullName(request.fullName().trim());
        }
        if (request.gender() != null) {
            user.setGender(request.gender());
        }
        if (request.address() != null) {
            String cleanAddress = normalizeFreeTextAddress(request.address());
            if (cleanAddress != null && addressVerificationService != null) {
                addressVerificationService.recordProfileAddressAttempt(user.getId(), cleanAddress, user.getAddress());
            }
            user.setAddress(cleanAddress);
        }
        if (request.dob() != null) {
            user.setDob(request.dob());
        }
if (request.phone() != null) {
            if (request.phone().isBlank()) {
                user.setPhone(null);
            } else {
                String cleanPhone = request.phone().trim().replaceAll("[\\s\\-()./]", "");
                if (!cleanPhone.equals(user.getPhone())) {
                    if (userRepository.existsByPhone(cleanPhone)) {
                        throw new BusinessException(UserErrorCode.USR_PHONE_ALREADY_EXISTS);
                    }
                    user.setPhone(cleanPhone);
                }
            }
        }
        if (request.avatarUrl() != null && !request.avatarUrl().isBlank()) {
            user.setAvatarUrl(request.avatarUrl().trim());
        }
        if (request.bio() != null) {
            user.setBio(request.bio().trim());
        }
        if (request.alias() != null) {
            user.setAlias(request.alias().trim());
        }
        if (request.storeName() != null && !request.storeName().isBlank()) {
            String cleanStoreName = request.storeName().trim();
            if (storeRepository != null) {
                storeRepository.findBySellerId(userId).ifPresent(store -> {
                    store.setName(cleanStoreName);
                    storeRepository.save(store);
                });
            }
            if (storeRegistrationRepository != null) {
                storeRegistrationRepository.findFirstByUserIdOrderByCreatedAtDesc(userId).ifPresent(reg -> {
                    reg.setStoreName(cleanStoreName);
                    storeRegistrationRepository.save(reg);
                });
            }
        }

        userRepository.save(user);

        // Phát tán Outbox event UserUpdated (SRS 2.8, UC-US-03)
        eventPublisher.publish("USER", user.getId().toString(), "user.updated.v1",
                Map.of(
                        "userId", user.getId(),
                        "email", user.getEmail(),
                        "fullName", user.getFullName(),
                        "updatedAt", Instant.now()
                ));

        return new IdResponse(user.getId());
    }

    // =========================================================================
    // CHANGE PASSWORD – UC-US-07, USR-WF-06
    // =========================================================================
    /**
     * Thay đổi mật khẩu người dùng đang đăng nhập.
     *
     * Quy trình:
     *   1. Kiểm tra xác nhận mật khẩu (confirmPassword phải khớp newPassword).
     *   2. Lấy thông tin user hiện tại từ DB theo userId.
     *   3. Kiểm tra mật khẩu hiện tại (currentPassword) có khớp với password_hash trong DB không.
     *   4. Kiểm tra mật khẩu mới không được trùng mật khẩu cũ.
     *   5. Mã hóa mật khẩu mới (BCrypt) và lưu xuống DB.
     *   6. Ghi Domain Event UserPasswordChanged vào Transactional Outbox.
     */
    @Override
    @Transactional
    public void changePassword(UUID userId, ChangePasswordRequest request) {
        // ── Bước 1: Kiểm tra khớp mật khẩu xác nhận (nếu có cung cấp) ───────
        if (request.confirmPassword() != null && !request.confirmPassword().isBlank()
                && !request.newPassword().equals(request.confirmPassword())) {
            throw new BusinessException(UserErrorCode.USR_CONFIRM_PASSWORD_MISMATCH);
        }

        // ── Bước 2: Lấy thông tin user ──────────────────────────────────────
        User user = userRepository.findByIdNotDeleted(userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        // ── Bước 3: Xác thực mật khẩu hiện tại ──────────────────────────────
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessException(UserErrorCode.USR_CURRENT_PASSWORD_INCORRECT);
        }

        // ── Bước 4: Kiểm tra mật khẩu mới không trùng mật khẩu cũ ──────────
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessException(UserErrorCode.USR_PASSWORD_SAME_AS_OLD);
        }

        // ── Bước 5: Cập nhật mật khẩu mới ───────────────────────────────────
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        // ── Bước 6: Ghi Domain Event vào Transactional Outbox ───────────────
        var event = new UserPasswordChanged(
                UUID.randomUUID().toString(),
                "user.password-changed.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                user.getId(),
                user.getEmail()
        );
        eventPublisher.publish("USER", user.getId().toString(), "user.password-changed.v1", event);

        log.info("Password changed successfully for user: {}", userId);
    }

    @Override
    @Transactional
    public IdResponse createUser(UUID adminId, AdminCreateUserRequest request) {
        String cleanEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(cleanEmail)) {
            throw new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS);
        }

        String cleanPhone = (request.phone() != null && !request.phone().isBlank())
                ? request.phone().trim()
                : null;
        if (cleanPhone != null && userRepository.existsByPhone(cleanPhone)) {
            throw new BusinessException(UserErrorCode.USR_PHONE_ALREADY_EXISTS);
        }

        String role = "BUYER";
        if (request.role() != null && !request.role().isBlank()) {
            String upperRole = request.role().trim().toUpperCase();
            if (!"BUYER".equals(upperRole) && !"SELLER".equals(upperRole) && !"ADMIN".equals(upperRole)) {
                throw new BusinessException(UserErrorCode.USR_ROLE_NOT_FOUND,
                        "Invalid role: " + request.role() + ". Allowed roles: BUYER, SELLER, ADMIN");
            }
            role = upperRole;
        }

        String status = (request.status() != null && !request.status().isBlank())
                ? request.status().trim().toUpperCase()
                : "ACTIVE";
        boolean active = "ACTIVE".equalsIgnoreCase(status);
        String cleanAddress = normalizeFreeTextAddress(request.address());

        User user = User.builder()
                .fullName(request.fullName().trim())
                .email(cleanEmail)
                .phone(cleanPhone)
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(role)
                .status(status)
                .active(active)
                .reputationScore(100)
                .auctionsWon(0)
                .totalTx(0)
                .gender(request.gender())
                .address(cleanAddress)
                .dob(request.dob())
                .identificationNumber(request.identificationNumber())
                .build();

        User saved = userRepository.save(user);

        if (cleanAddress != null && addressVerificationService != null) {
            addressVerificationService.recordAdminUserAddressAttempt(
                    adminId,
                    saved.getId(),
                    "ADMIN_USER_CREATE",
                    cleanAddress,
                    null
            );
        }

        // Phát tán Outbox domain event UserRegistered (đồng bộ user_contact và welcome email)
        var event = new UserRegistered(
                UUID.randomUUID().toString(),
                "user.registered.v1",
                Instant.now(),
                MDC.get(TraceIdFilter.MDC_KEY),
                saved.getId(),
                saved.getEmail(),
                saved.getRole(),
                saved.getFullName()
        );
        eventPublisher.publish("USER", saved.getId().toString(), "user.registered.v1", event);

        log.info("Admin {} created user {} with role {} and status {}", adminId, saved.getId(), saved.getRole(), saved.getStatus());

        if (auditLogService != null) {
            try {
                String adminName = resolveAuditActorName(adminId);
                auditLogService.recordAudit(
                        "ADMIN_USER_CREATED",
                        "auth",
                        adminId != null ? adminId.toString() : "SYS-000",
                        adminName,
                        "ADMIN",
                        "127.0.0.1",
                        "USER",
                        saved.getId().toString(),
                        Map.of("userId", saved.getId(), "targetName", saved.getFullName(), "email", saved.getEmail(), "role", saved.getRole(), "status", saved.getStatus())
                );
            } catch (Exception ignored) {}
        }

        return new IdResponse(saved.getId());
    }

    @Override
    @Transactional(readOnly = true)
    public AdminUserPageResponse searchUsers(int page, int limit, String keyword) {
        // SRS 3.1.1.1.3 & UC-US-04 BR-1: Mặc định sắp xếp theo full_name ASC
        int pageIndex = Math.max(0, page - 1);
        int pageSize = Math.max(1, limit);
        Pageable pageable = PageRequest.of(pageIndex, pageSize, Sort.by(Sort.Direction.ASC, "fullName"));

        Page<User> userPage = userRepository.searchUsers(keyword, pageable);

        List<AdminUserSummaryResponse> items = userPage.getContent().stream()
                .map(this::toSummaryResponse)
                .collect(Collectors.toList());

        PaginationResponse pagination = new PaginationResponse(
                page,
                limit,
                userPage.getTotalElements(),
                userPage.getTotalPages()
        );

        return new AdminUserPageResponse(items, pagination);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminUserDetailResponse getUserById(UUID id) {
        User user = userRepository.findByIdNotDeleted(id)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        return toDetailResponse(user);
    }

    @Override
    @Transactional
    public void updateUser(UUID adminId, UUID targetUserId, AdminUpdateUserRequest request) {
        User user = userRepository.findByIdNotDeleted(targetUserId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        // Safeguards an ninh (UC-US-03, Q8a, Q8b, CR-ROLE-01):
        if (request.role() != null && !request.role().equalsIgnoreCase(user.getRole())) {
            if ("ADMIN".equalsIgnoreCase(user.getRole())) {
                if (adminId.equals(targetUserId)) {
                    throw new BusinessException(UserErrorCode.USR_CANNOT_DELETE_SELF,
                            "Administrators cannot demote their own role");
                }
                if (userRepository.countActiveAdmins() <= 1) {
                    throw new BusinessException(UserErrorCode.USR_CANNOT_REMOVE_LAST_ADMIN);
                }
            }
            user.setRole(request.role().toUpperCase());
            if ("SELLER".equalsIgnoreCase(user.getRole())
                    && walletRepository != null
                    && walletRepository.findByUserIdAndType(user.getId(), "SELLER").isEmpty()) {
                UUID storeId = storeRepository != null
                        ? storeRepository.findBySellerId(user.getId()).map(StoreJpaEntity::getId).orElse(null)
                        : null;
                com.nexus.user.infrastructure.persistence.WalletJpaEntity sellerWallet =
                        com.nexus.user.infrastructure.persistence.WalletJpaEntity.builder()
                                .userId(user.getId())
                                .storeId(storeId)
                                .type("SELLER")
                                .currency("VND")
                                .balance(BigDecimal.ZERO)
                                .holdBalance(BigDecimal.ZERO)
                                .status("ACTIVE")
                                .build();
                walletRepository.save(sellerWallet);
                log.info("Auto-created SELLER wallet for user {} upon admin role assignment", user.getId());
            }
            eventPublisher.publish("USER", user.getId().toString(), "user.role.assigned.v1",
                    Map.of("userId", user.getId(), "newRole", user.getRole()));
        }

        if (request.status() != null && !request.status().equalsIgnoreCase(user.getStatus())) {
            String newStatus = request.status().toUpperCase();
            if ("ADMIN".equalsIgnoreCase(user.getRole()) && !"ACTIVE".equalsIgnoreCase(newStatus)) {
                if (adminId.equals(targetUserId)) {
                    throw new BusinessException(UserErrorCode.USR_CANNOT_DELETE_SELF,
                            "Administrators cannot disable their own account");
                }
                if (userRepository.countActiveAdmins() <= 1) {
                    throw new BusinessException(UserErrorCode.USR_CANNOT_REMOVE_LAST_ADMIN);
                }
            }
            user.setStatus(newStatus);
            user.setActive("ACTIVE".equalsIgnoreCase(newStatus));
        }

        if (request.fullName() != null && !request.fullName().isBlank()) {
            user.setFullName(request.fullName().trim());
        }
        if (request.email() != null && !request.email().isBlank() && !request.email().trim().equalsIgnoreCase(user.getEmail())) {
            String cleanEmail = request.email().trim().toLowerCase();
            if (userRepository.existsByEmail(cleanEmail)) {
                throw new BusinessException(UserErrorCode.USR_EMAIL_ALREADY_EXISTS);
            }
            user.setEmail(cleanEmail);
        }
        if (request.phone() != null) {
            if (request.phone().isBlank()) {
                user.setPhone(null);
            } else {
                String cleanPhone = request.phone().trim().replaceAll("[\\s\\-()./]", "");
                if (!cleanPhone.equals(user.getPhone())) {
                    if (userRepository.existsByPhone(cleanPhone)) {
                        throw new BusinessException(UserErrorCode.USR_PHONE_ALREADY_EXISTS);
                    }
                    user.setPhone(cleanPhone);
                }
            }
        }
        if (request.gender() != null) {
            user.setGender(request.gender());
        }
        if (request.address() != null) {
            String cleanAddress = normalizeFreeTextAddress(request.address());
            if (cleanAddress != null && addressVerificationService != null) {
                addressVerificationService.recordAdminUserAddressAttempt(
                        adminId,
                        user.getId(),
                        "ADMIN_USER_UPDATE",
                        cleanAddress,
                        user.getAddress()
                );
            }
            user.setAddress(cleanAddress);
        }
        if (request.dob() != null) {
            user.setDob(request.dob());
        }

        userRepository.save(user);

        if (userPermissionService != null && !UserPermissionServiceImpl.isEligibleActiveAdmin(user)) {
            userPermissionService.revokeAllActivePermissions(
                    adminId,
                    user.getId(),
                    "Account became ineligible for ADMIN permissions (role=" + user.getRole()
                            + ", status=" + user.getStatus() + ", active=" + user.getActive() + ")",
                    "ADMIN_USER_UPDATED"
            );
        }

        eventPublisher.publish("USER", user.getId().toString(), "user.updated.v1",
                Map.of(
                        "userId", user.getId(),
                        "email", user.getEmail(),
                        "fullName", user.getFullName(),
                        "updatedAt", Instant.now()
                ));

        if (auditLogService != null) {
            try {
                String adminName = resolveAuditActorName(adminId);
                auditLogService.recordAudit(
                        "ADMIN_USER_UPDATED",
                        "auth",
                        adminId != null ? adminId.toString() : "SYS-000",
                        adminName,
                        "ADMIN",
                        "127.0.0.1",
                        "USER",
                        user.getId().toString(),
                        Map.of("userId", user.getId(), "targetName", user.getFullName(), "role", user.getRole(), "status", user.getStatus())
                );
            } catch (Exception ignored) {}
        }
    }

    @Override
    @Transactional
    public void softDeleteUser(UUID adminId, UUID targetUserId) {
        // Safeguard 1: Chống tự xóa tài khoản của chính mình (UC-US-05 / Q8a)
        if (adminId.equals(targetUserId)) {
            throw new BusinessException(UserErrorCode.USR_CANNOT_DELETE_SELF);
        }

        User user = userRepository.findById(targetUserId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_USER_NOT_FOUND));

        // Safeguard 2: Chống xóa lại tài khoản đã xóa (1-AF)
        if (user.isDeleted()) {
            throw new BusinessException(UserErrorCode.USR_USER_ALREADY_DELETED);
        }

        // Safeguard 3: Chống xóa Administrator cuối cùng (Q8a, Q8b)
        if ("ADMIN".equalsIgnoreCase(user.getRole())) {
            if (userRepository.countActiveAdmins() <= 1) {
                throw new BusinessException(UserErrorCode.USR_CANNOT_REMOVE_LAST_ADMIN);
            }
        }

        user.setDeletedAt(Instant.now());
        user.setActive(false);
        user.setStatus("DELETED");
        userRepository.save(user);

        if (userPermissionService != null) {
            userPermissionService.revokeAllActivePermissions(
                    adminId,
                    user.getId(),
                    "Account soft deleted",
                    "ADMIN_USER_SOFT_DELETED"
            );
        }

        // Phát tán Outbox event UserDeleted (SRS 2.8, UC-US-05)
        eventPublisher.publish("USER", user.getId().toString(), "user.deleted.v1",
                Map.of("userId", user.getId(), "deletedBy", adminId, "deletedAt", Instant.now()));

        if (auditLogService != null) {
            try {
                String adminName = resolveAuditActorName(adminId);
                auditLogService.recordAudit(
                        "ADMIN_USER_SOFT_DELETED",
                        "auth",
                        adminId != null ? adminId.toString() : "SYS-000",
                        adminName,
                        "ADMIN",
                        "127.0.0.1",
                        "USER",
                        user.getId().toString(),
                        Map.of("userId", user.getId(), "targetName", user.getFullName(), "deletedBy", adminId != null ? adminId.toString() : "SYS-000", "deletedByName", adminName)
                );
            } catch (Exception ignored) {}
        }
    }

    private String resolveAuditActorName(UUID actorId) {
        if (actorId == null) {
            return "Quản trị viên hệ thống";
        }
        return userRepository.findById(actorId)
                .map(User::getFullName)
                .filter(name -> name != null && !name.isBlank())
                .orElse("Quản trị viên hệ thống");
    }

    private UserProfileResponse toProfileResponse(User user) {
        List<UserAddressResponse> addresses = userAddressService != null
                ? userAddressService.getAddresses(user.getId())
                : null;
        List<UserPaymentMethodResponse> paymentMethods = userPaymentMethodService != null
                ? userPaymentMethodService.getPaymentMethods(user.getId())
                : null;
        String resolvedStoreName = resolveStoreName(user);
        ResolvedUserStats resolvedStats = resolveDetailedUserStats(user);
        return new UserProfileResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.getGender(),
                user.getIdentificationNumber(),
                user.getAddress(),
                user.getDob(),
                user.getRole(),
                user.getReputationScore(),
                resolvedStats.auctionsWon(),
                resolvedStats.totalTx(),
                user.getAvatarUrl(),
                user.getBio(),
                user.getAlias(),
                resolvedStoreName,
                addresses,
                paymentMethods
        );
    }

    private AdminUserSummaryResponse toSummaryResponse(User user) {
        ResolvedUserStats localStats = resolveLocalUserStats(user);
        return new AdminUserSummaryResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.getRole(),
                user.getStatus(),
                user.getReputationScore(),
                user.getIdentificationNumber(),
                user.getGender(),
                user.getAddress(),
                user.getDob(),
                localStats.auctionsWon(),
                localStats.totalTx(),
                user.getCreatedAt(),
                user.getAvatarUrl()
        );
    }

    private AdminUserDetailResponse toDetailResponse(User user) {
        List<UserComplianceLogDto> complianceLogs = java.util.Collections.emptyList();
        List<UserActivityLogDto> activityTrail = java.util.Collections.emptyList();
        if (auditLogService != null && user.getId() != null) {
            try {
                UserComplianceSummaryResponse summary = auditLogService.getUserComplianceSummary(user.getId());
                if (summary != null && summary.items() != null) {
                    complianceLogs = summary.items();
                }
                activityTrail = auditLogService.getUserActivityTrail(user.getId());
            } catch (Exception ignored) {}
        }

        ResolvedUserStats resolvedStats = resolveDetailedUserStats(user);

        return new AdminUserDetailResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.getRole(),
                user.getStatus(),
                user.getReputationScore(),
                resolvedStats.auctionsWon(),
                resolvedStats.totalTx(),
                user.getIdentificationNumber(),
                user.getGender(),
                user.getAddress(),
                user.getDob(),
                user.getCreatedAt(),
                user.getUpdatedAt(),
                complianceLogs,
                activityTrail,
                resolvedStats.totalAuctionsJoined(),
                resolvedStats.auctionStatsAvailable()
        );
    }

    private record ResolvedUserStats(
            int auctionsWon,
            int totalTx,
            Integer totalAuctionsJoined,
            Boolean auctionStatsAvailable
    ) {
    }

    private ResolvedUserStats resolveLocalUserStats(User user) {
        int storedWon = user.getAuctionsWon() != null ? Math.max(0, user.getAuctionsWon()) : 0;
        int storedTx = user.getTotalTx() != null ? Math.max(0, user.getTotalTx()) : 0;
        if (walletTransactionRepository == null || user.getId() == null) {
            return new ResolvedUserStats(storedWon, storedTx, null, null);
        }
        int paidAuctionWon = (int) Math.max(0L, walletTransactionRepository.countDistinctPaidAuctionOrdersByUserId(user.getId()));
        int paidOrders = (int) Math.max(0L, walletTransactionRepository.countDistinctPaidOrdersByUserId(user.getId()));
        return new ResolvedUserStats(
                Math.max(storedWon, paidAuctionWon),
                Math.max(storedTx, paidOrders),
                null,
                null
        );
    }

    private ResolvedUserStats resolveDetailedUserStats(User user) {
        ResolvedUserStats local = resolveLocalUserStats(user);
        if (auctionStatsClient == null || user.getId() == null) {
            return local;
        }
        return auctionStatsClient.getUserAuctionStats(user.getId())
                .map(stats -> new ResolvedUserStats(
                        Math.max(local.auctionsWon(), Math.max(0, stats.auctionsWon())),
                        local.totalTx(),
                        Math.max(0, stats.totalAuctionsJoined()),
                        Boolean.TRUE
                ))
                .orElseGet(() -> new ResolvedUserStats(
                        local.auctionsWon(),
                        local.totalTx(),
                        null,
                        Boolean.FALSE
                ));
    }
}
