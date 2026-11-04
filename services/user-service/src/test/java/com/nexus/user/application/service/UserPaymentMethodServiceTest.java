package com.nexus.user.application.service;

import com.nexus.common.exception.BusinessException;
import com.nexus.user.application.dto.UserPaymentMethodRequest;
import com.nexus.user.application.dto.UserPaymentMethodResponse;
import com.nexus.user.infrastructure.exception.UserErrorCode;
import com.nexus.user.infrastructure.persistence.UserPaymentMethodJpaEntity;
import com.nexus.user.infrastructure.persistence.UserPaymentMethodJpaRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserPaymentMethodServiceTest {

    @Mock
    private UserPaymentMethodJpaRepository paymentMethodRepository;

    @InjectMocks
    private UserPaymentMethodServiceImpl paymentMethodService;

    @Test
    @DisplayName("createPaymentMethod - First bank account is automatically default, holder name normalized, VietQR generated")
    void createPaymentMethod_FirstAccountBecomesDefault() {
        UUID userId = UUID.randomUUID();
        UUID pmId = UUID.randomUUID();

        when(paymentMethodRepository.countByUserId(userId)).thenReturn(0L);
        when(paymentMethodRepository.existsByUserIdAndBankCodeIgnoreCaseAndAccountNumber(userId, "VCB", "1029384756"))
                .thenReturn(false);

        when(paymentMethodRepository.save(any(UserPaymentMethodJpaEntity.class))).thenAnswer(inv -> {
            UserPaymentMethodJpaEntity e = inv.getArgument(0);
            e.setId(pmId);
            e.setCreatedAt(Instant.now());
            e.setUpdatedAt(Instant.now());
            return e;
        });

        UserPaymentMethodRequest request = new UserPaymentMethodRequest(
                "BANK_ACCOUNT",
                "Tài khoản chính",
                "vcb",
                "Vietcombank",
                "1029 3847-56",
                "Nguyễn Văn Đạt",
                "Chi nhánh Sài Gòn",
                false
        );

        UserPaymentMethodResponse response = paymentMethodService.createPaymentMethod(userId, request);

        assertThat(response.id()).isEqualTo(pmId);
        assertThat(response.isDefault()).isTrue();
        assertThat(response.bankCode()).isEqualTo("VCB");
        assertThat(response.accountNumber()).isEqualTo("1029384756");
        assertThat(response.maskedAccountNumber()).isEqualTo("•••• •••• 4756");
        assertThat(response.accountHolderName()).isEqualTo("NGUYEN VAN DAT");
        assertThat(response.vietQrUrl()).contains("https://img.vietqr.io/image/VCB-1029384756-compact2.png");
        verify(paymentMethodRepository, never()).clearDefaultForUser(any());
    }

    @Test
    @DisplayName("createPaymentMethod - Rejects duplicate bank account for same user")
    void createPaymentMethod_RejectsDuplicateAccount() {
        UUID userId = UUID.randomUUID();
        when(paymentMethodRepository.countByUserId(userId)).thenReturn(1L);
        when(paymentMethodRepository.existsByUserIdAndBankCodeIgnoreCaseAndAccountNumber(userId, "TCB", "1903847561"))
                .thenReturn(true);

        UserPaymentMethodRequest request = new UserPaymentMethodRequest(
                "BANK_ACCOUNT",
                "Techcombank",
                "TCB",
                "Techcombank",
                "1903847561",
                "NGUYEN VAN A",
                null,
                false
        );

        assertThatThrownBy(() -> paymentMethodService.createPaymentMethod(userId, request))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(UserErrorCode.USR_PAYMENT_ACCOUNT_ALREADY_EXISTS);
    }

    @Test
    @DisplayName("deletePaymentMethod - Deleting default account promotes most recent remaining account to default")
    void deletePaymentMethod_PromotesFallbackDefault() {
        UUID userId = UUID.randomUUID();
        UUID deletedId = UUID.randomUUID();
        UUID remainingId = UUID.randomUUID();

        UserPaymentMethodJpaEntity defaultEntity = UserPaymentMethodJpaEntity.builder()
                .id(deletedId)
                .userId(userId)
                .bankCode("VCB")
                .bankName("Vietcombank")
                .accountNumber("1029384756")
                .accountHolderName("NGUYEN VAN A")
                .isDefault(true)
                .build();

        UserPaymentMethodJpaEntity remainingEntity = UserPaymentMethodJpaEntity.builder()
                .id(remainingId)
                .userId(userId)
                .bankCode("TCB")
                .bankName("Techcombank")
                .accountNumber("1903847561")
                .accountHolderName("NGUYEN VAN A")
                .isDefault(false)
                .build();

        when(paymentMethodRepository.findByIdAndUserId(deletedId, userId)).thenReturn(Optional.of(defaultEntity));
        when(paymentMethodRepository.findFirstByUserIdOrderByCreatedAtDesc(userId)).thenReturn(Optional.of(remainingEntity));

        paymentMethodService.deletePaymentMethod(userId, deletedId);

        assertThat(remainingEntity.isDefault()).isTrue();
        verify(paymentMethodRepository).delete(defaultEntity);
        verify(paymentMethodRepository).save(remainingEntity);
    }
}

