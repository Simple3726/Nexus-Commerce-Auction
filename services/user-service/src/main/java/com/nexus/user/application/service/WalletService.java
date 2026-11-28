package com.nexus.user.application.service;

import com.nexus.user.application.dto.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface WalletService {

    List<WalletResponse> getMyWallets(UUID userId);

    WalletResponse getWalletByType(UUID userId, String walletType);

    Page<WalletTransactionResponse> getWalletTransactions(UUID userId, String walletType, Pageable pageable);

    TopUpInitiateResponse initiateTopUp(UUID userId, TopUpRequest request, String clientIp);

    VnPayIpnResponse processVnpayIpn(Map<String, String> queryParams);

    WalletResponse verifyVnpayReturn(Map<String, String> queryParams);

    default WalletResponse verifyVnpayReturn(UUID authenticatedUserId, Map<String, String> queryParams) {
        return verifyVnpayReturn(queryParams);
    }

    PayoutResponse requestWithdrawal(UUID userId, WithdrawRequest request);

    WithdrawOtpInitiateResponse requestWithdrawalOtp(UUID userId, WithdrawRequest request);

    WithdrawOtpInitiateResponse resendWithdrawalOtp(UUID userId, String walletType);

    PayoutResponse verifyWithdrawalOtp(UUID userId, VerifyWithdrawOtpRequest request);

    Page<PayoutResponse> getMyPayoutRequests(UUID userId, Pageable pageable);

    WalletEscrowResponse processEscrowOperation(WalletEscrowRequest request);

    WalletEscrowResponse payOrderFromWallet(UUID buyerId, PayOrderFromWalletRequest request);
}

