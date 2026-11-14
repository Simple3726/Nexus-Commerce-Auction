package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.UserPaymentMethodRequest;
import com.nexus.user.application.dto.UserPaymentMethodResponse;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserPaymentMethodJpaEntity;
import com.nexus.user.infrastructure.persistence.UserPaymentMethodJpaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserPaymentMethodServiceImpl implements UserPaymentMethodService {

    private static final int MAX_PAYMENT_METHODS_PER_USER = 10;

    private final UserPaymentMethodJpaRepository paymentMethodRepository;

    @Override
    @Transactional(readOnly = true)
    public List<UserPaymentMethodResponse> getPaymentMethods(UUID userId) {
        return paymentMethodRepository.findByUserIdOrderByIsDefaultDescCreatedAtDesc(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public UserPaymentMethodResponse getPaymentMethodById(UUID userId, UUID paymentMethodId) {
        UserPaymentMethodJpaEntity entity = paymentMethodRepository.findByIdAndUserId(paymentMethodId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_PAYMENT_METHOD_NOT_FOUND));
        return toResponse(entity);
    }

    @Override
    @Transactional
    public UserPaymentMethodResponse createPaymentMethod(UUID userId, UserPaymentMethodRequest request) {
        long existingCount = paymentMethodRepository.countByUserId(userId);
        if (existingCount >= MAX_PAYMENT_METHODS_PER_USER) {
            throw new BusinessException(UserErrorCode.USR_PAYMENT_METHOD_LIMIT_EXCEEDED);
        }

        String cleanBankCode = request.bankCode().trim().toUpperCase(Locale.ROOT);
        String cleanAccountNumber = normalizeAccountNumber(request.accountNumber());

        if (paymentMethodRepository.existsByUserIdAndBankCodeIgnoreCaseAndAccountNumber(userId, cleanBankCode, cleanAccountNumber)) {
            throw new BusinessException(UserErrorCode.USR_PAYMENT_ACCOUNT_ALREADY_EXISTS);
        }

        boolean shouldBeDefault = existingCount == 0 || Boolean.TRUE.equals(request.isDefault());
        if (shouldBeDefault && existingCount > 0) {
            paymentMethodRepository.clearDefaultForUser(userId);
        }

        UserPaymentMethodJpaEntity entity = UserPaymentMethodJpaEntity.builder()
                .userId(userId)
                .paymentType(normalizePaymentType(request.paymentType()))
                .label(trimOrNull(request.label()))
                .bankCode(cleanBankCode)
                .bankName(request.bankName().trim())
                .accountNumber(cleanAccountNumber)
                .accountHolderName(normalizeAccountHolderName(request.accountHolderName()))
                .branchName(trimOrNull(request.branchName()))
                .isDefault(shouldBeDefault)
                .isVerified(true)
                .build();

        UserPaymentMethodJpaEntity saved = paymentMethodRepository.save(entity);
        log.info("Created payment method {} for user {} (default={})", saved.getId(), userId, saved.isDefault());
        return toResponse(saved);
    }

    @Override
    @Transactional
    public UserPaymentMethodResponse updatePaymentMethod(UUID userId, UUID paymentMethodId, UserPaymentMethodRequest request) {
        UserPaymentMethodJpaEntity entity = paymentMethodRepository.findByIdAndUserId(paymentMethodId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_PAYMENT_METHOD_NOT_FOUND));

        String cleanBankCode = request.bankCode().trim().toUpperCase(Locale.ROOT);
        String cleanAccountNumber = normalizeAccountNumber(request.accountNumber());

        if (paymentMethodRepository.existsByUserIdAndBankCodeIgnoreCaseAndAccountNumberAndIdNot(
                userId, cleanBankCode, cleanAccountNumber, paymentMethodId)) {
            throw new BusinessException(UserErrorCode.USR_PAYMENT_ACCOUNT_ALREADY_EXISTS);
        }

        if (Boolean.TRUE.equals(request.isDefault()) && !entity.isDefault()) {
            paymentMethodRepository.clearDefaultForUser(userId);
            entity.setDefault(true);
        }

        entity.setPaymentType(normalizePaymentType(request.paymentType()));
        entity.setLabel(trimOrNull(request.label()));
        entity.setBankCode(cleanBankCode);
        entity.setBankName(request.bankName().trim());
        entity.setAccountNumber(cleanAccountNumber);
        entity.setAccountHolderName(normalizeAccountHolderName(request.accountHolderName()));
        entity.setBranchName(trimOrNull(request.branchName()));

        UserPaymentMethodJpaEntity saved = paymentMethodRepository.save(entity);
        return toResponse(saved);
    }

    @Override
    @Transactional
    public UserPaymentMethodResponse setDefaultPaymentMethod(UUID userId, UUID paymentMethodId) {
        UserPaymentMethodJpaEntity entity = paymentMethodRepository.findByIdAndUserId(paymentMethodId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_PAYMENT_METHOD_NOT_FOUND));

        if (!entity.isDefault()) {
            paymentMethodRepository.clearDefaultForUser(userId);
            entity.setDefault(true);
            entity = paymentMethodRepository.save(entity);
        }

        return toResponse(entity);
    }

    @Override
    @Transactional
    public void deletePaymentMethod(UUID userId, UUID paymentMethodId) {
        UserPaymentMethodJpaEntity entity = paymentMethodRepository.findByIdAndUserId(paymentMethodId, userId)
                .orElseThrow(() -> new BusinessException(UserErrorCode.USR_PAYMENT_METHOD_NOT_FOUND));

        boolean wasDefault = entity.isDefault();
        paymentMethodRepository.delete(entity);
        paymentMethodRepository.flush();

        if (wasDefault) {
            paymentMethodRepository.findFirstByUserIdOrderByCreatedAtDesc(userId)
                    .ifPresent(nextDefault -> {
                        nextDefault.setDefault(true);
                        paymentMethodRepository.save(nextDefault);
                    });
        }
    }

    private String normalizePaymentType(String paymentType) {
        if (paymentType == null || paymentType.isBlank()) {
            return "BANK_ACCOUNT";
        }
        return paymentType.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeAccountNumber(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.trim().replaceAll("[\\s\\-]", "");
    }

    private String normalizeAccountHolderName(String raw) {
        if (raw == null) {
            return "";
        }
        String normalized = Normalizer.normalize(raw.trim(), Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'D');
        return normalized.replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }

    private String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String maskAccountNumber(String accountNumber) {
        if (accountNumber == null || accountNumber.length() <= 4) {
            return accountNumber;
        }
        int visibleDigits = 4;
        String suffix = accountNumber.substring(accountNumber.length() - visibleDigits);
        return "•••• •••• " + suffix;
    }

    private String buildVietQrUrl(String bankCode, String accountNumber, String accountHolderName) {
        if (bankCode == null || bankCode.isBlank() || accountNumber == null || accountNumber.isBlank()) {
            return null;
        }
        String encodedHolder = accountHolderName != null
                ? URLEncoder.encode(accountHolderName, StandardCharsets.UTF_8)
                : "";
        return String.format(
                "https://img.vietqr.io/image/%s-%s-compact2.png?accountName=%s",
                bankCode.trim(),
                accountNumber.trim(),
                encodedHolder
        );
    }

    private UserPaymentMethodResponse toResponse(UserPaymentMethodJpaEntity entity) {
        return new UserPaymentMethodResponse(
                entity.getId(),
                entity.getUserId(),
                entity.getPaymentType(),
                entity.getLabel(),
                entity.getBankCode(),
                entity.getBankName(),
                entity.getAccountNumber(),
                maskAccountNumber(entity.getAccountNumber()),
                entity.getAccountHolderName(),
                entity.getBranchName(),
                buildVietQrUrl(entity.getBankCode(), entity.getAccountNumber(), entity.getAccountHolderName()),
                entity.isDefault(),
                entity.isVerified(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}

