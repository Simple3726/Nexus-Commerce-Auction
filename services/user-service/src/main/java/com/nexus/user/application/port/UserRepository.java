package com.nexus.user.application.port;

import com.nexus.user.domain.model.User;

import java.util.Optional;
import java.util.UUID;

/**
 * Port (interface) – application layer định nghĩa, infrastructure layer implement.
 * Domain không biết gì về JPA.
 */
public interface UserRepository {

    /** Kiểm tra email đã tồn tại chưa – dùng khi Register để báo lỗi USR_EMAIL_ALREADY_EXISTS. */
    boolean existsByEmail(String email);

    /** Kiểm tra phone đã tồn tại chưa – dùng khi Register để báo lỗi USR_PHONE_ALREADY_EXISTS. */
    boolean existsByPhone(String phone);

    /** Tìm user theo ID – dùng khi Refresh Token (kiểm tra user còn active). */
    Optional<User> findById(UUID id);

    /** Tìm user theo email HOẶC phone – identifier có thể là một trong hai khi Login. */
    Optional<User> findByEmailOrPhone(String identifier);

    /** Lưu user mới hoặc cập nhật – trả về domain model đã được gán ID. */
    User save(User user);
}
