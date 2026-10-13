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
    @DisplayName("UC-US-06: Xem hồ sơ cá nhân thành công")
    void getProfile_success() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));

        UserProfileResponse res = userService.getProfile(sampleUserId);

        assertNotNull(res);
        assertEquals("Alex Vance", res.fullName());
        assertEquals(98, res.trustScore());
    }

    @Test
    @DisplayName("UC-US-06: Xem hồ sơ không tồn tại ném USR_USER_NOT_FOUND")
    void getProfile_notFound_throwsException() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.getProfile(sampleUserId));
        assertEquals(UserErrorCode.USR_USER_NOT_FOUND, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-03: Cập nhật hồ sơ cá nhân thành công và bắn Outbox event")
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
    @DisplayName("UC-US-03: Cập nhật email đã tồn tại ném USR_EMAIL_ALREADY_EXISTS")
    void updateProfile_duplicateEmail_throwsException() {
        when(userRepository.findByIdNotDeleted(sampleUserId)).thenReturn(Optional.of(sampleUser));
        when(userRepository.existsByEmail("exist@email.com")).thenReturn(true);

        UpdateProfileRequest req = new UpdateProfileRequest(null, null, null, null, "exist@email.com");

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.updateProfile(sampleUserId, req));
        assertEquals(UserErrorCode.USR_EMAIL_ALREADY_EXISTS, ex.getErrorCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    @DisplayName("UC-US-04: Tìm kiếm danh sách người dùng phân trang")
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
    @DisplayName("UC-US-05 / Q8a: Admin không thể tự xóa tài khoản của chính mình")
    void softDeleteUser_deleteSelf_throwsException() {
        BusinessException ex = assertThrows(BusinessException.class, () -> userService.softDeleteUser(adminId, adminId));
        assertEquals(UserErrorCode.USR_CANNOT_DELETE_SELF, ex.getErrorCode());
    }

    @Test
    @DisplayName("UC-US-05 / Q8a: Không thể xóa tài khoản Administrator cuối cùng")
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
    @DisplayName("UC-US-05: Xóa mềm thành công và bắn Outbox event")
    void softDeleteUser_success() {
        when(userRepository.findById(sampleUserId)).thenReturn(Optional.of(sampleUser));

        userService.softDeleteUser(adminId, sampleUserId);

        assertTrue(sampleUser.isDeleted());
        assertFalse(sampleUser.getActive());
        assertEquals("DELETED", sampleUser.getStatus());
        verify(userRepository).save(sampleUser);
        verify(eventPublisher).publish(eq("USER"), eq(sampleUserId.toString()), eq("user.deleted.v1"), any());
    }
}
