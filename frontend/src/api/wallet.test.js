import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeWallet,
  normalizeWalletTransaction,
  normalizePayout,
  getMyWallets,
  getWalletByType,
  getWalletTransactions,
  initiateTopUp,
  requestWithdrawal,
  requestWithdrawalOtp,
  resendWithdrawalOtp,
  verifyWithdrawalOtp,
  getSellerWallet,
  getSellerTransactions,
  requestSellerWithdrawal,
  requestSellerWithdrawalOtp,
  resendSellerWithdrawalOtp,
  verifySellerWithdrawalOtp,
} from './wallet'

describe('wallet API module', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('normalizeWallet handles camelCase and snake_case correctly', () => {
    const raw = {
      id: 'wal-123',
      type: 'buyer',
      balance: 1000000,
      hold_balance: 200000,
      available_balance: 800000,
      status: 'active',
    }
    const normalized = normalizeWallet(raw)
    expect(normalized.id).toBe('wal-123')
    expect(normalized.type).toBe('BUYER')
    expect(normalized.balance).toBe(1000000)
    expect(normalized.holdBalance).toBe(200000)
    expect(normalized.availableBalance).toBe(800000)
    expect(normalized.status).toBe('ACTIVE')
  })

  it('normalizeWalletTransaction handles fields accurately', () => {
    const raw = {
      id: 'tx-1',
      amount: 50000,
      direction: 'credit',
      reference_type: 'top_up',
      reference_id: 'REF-123',
      description: 'Test Top-up',
    }
    const norm = normalizeWalletTransaction(raw)
    expect(norm.amount).toBe(50000)
    expect(norm.direction).toBe('CREDIT')
    expect(norm.referenceType).toBe('TOP_UP')
    expect(norm.referenceId).toBe('REF-123')
    expect(norm.description).toBe('Test Top-up')
    expect(norm.availableBalanceAfter).toBe(0)
  })

  it('normalizeWalletTransaction parses holdBalanceAfter and availableBalanceAfter for AUCTION_DEPOSIT_HOLD', () => {
    const raw = {
      id: 'tx-hold-1',
      amount: 2800000,
      direction: 'DEBIT',
      referenceType: 'AUCTION_DEPOSIT_HOLD',
      referenceId: 'AUC-1:DEP-1',
      balanceBefore: 100000000,
      balanceAfter: 100000000,
      holdBalanceBefore: 0,
      holdBalanceAfter: 2800000,
      availableBalanceAfter: 97200000,
      description: 'Đặt cọc tham gia đấu giá',
    }
    const norm = normalizeWalletTransaction(raw)
    expect(norm.balanceAfter).toBe(100000000)
    expect(norm.holdBalanceBefore).toBe(0)
    expect(norm.holdBalanceAfter).toBe(2800000)
    expect(norm.availableBalanceAfter).toBe(97200000)

    const computedFallback = normalizeWalletTransaction({
      id: 'tx-hold-2',
      amount: 1420000,
      direction: 'DEBIT',
      reference_type: 'AUCTION_DEPOSIT_HOLD',
      balance_after: 100000000,
      hold_balance_after: 1420000,
    })
    expect(computedFallback.availableBalanceAfter).toBe(98580000)
  })

  it('normalizePayout parses payout payload correctly', () => {
    const raw = {
      id: 'po-1',
      amount: 500000,
      fee: 0,
      net_amount: 500000,
      bank_code: 'vcb',
      bank_account_number: '123456789',
      bank_account_holder: 'NGUYEN VAN A',
      status: 'pending',
    }
    const norm = normalizePayout(raw)
    expect(norm.bankCode).toBe('VCB')
    expect(norm.bankAccountNumber).toBe('123456789')
    expect(norm.status).toBe('PENDING')
    expect(norm.netAmount).toBe(500000)
  })

  it('getMyWallets calls /wallets/me endpoint', async () => {
    const mockWallets = [
      { id: 'w1', type: 'BUYER', balance: 500000, holdBalance: 0, availableBalance: 500000 },
    ]
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockWallets)

    const res = await getMyWallets()
    expect(spy).toHaveBeenCalledWith('/wallets/me', { method: 'GET' })
    expect(res).toHaveLength(1)
    expect(res[0].id).toBe('w1')
  })

  it('getWalletByType calls GET /wallets/me/:type', async () => {
    const mockWallet = { id: 'w-buyer', type: 'BUYER', balance: 500000, availableBalance: 500000 }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockWallet)

    const res = await getWalletByType('BUYER')
    expect(spy).toHaveBeenCalledWith('/wallets/me/BUYER', { method: 'GET', noCache: true })
    expect(res.id).toBe('w-buyer')
  })

  it('getWalletTransactions calls GET /wallets/me/:type/transactions', async () => {
    const mockPage = { content: [{ id: 'tx-1', amount: 100000 }] }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockPage)

    const res = await getWalletTransactions('BUYER', { page: 0, size: 20 })
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('/wallets/me/BUYER/transactions'), { method: 'GET' })
    expect(res.content).toHaveLength(1)
  })

  it('initiateTopUp calls POST /wallets/top-up', async () => {
    const mockRes = {
      paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?...',
      txnRef: 'TXN-123',
    }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockRes)

    const res = await initiateTopUp({ amount: 100000, walletType: 'BUYER', bankCode: 'NCB' })
    expect(spy).toHaveBeenCalledWith('/wallets/top-up', {
      method: 'POST',
      body: JSON.stringify({
        amount: 100000,
        walletType: 'BUYER',
        bankCode: 'NCB',
      }),
    })
    expect(res.txnRef).toBe('TXN-123')
  })

  it('requestWithdrawal calls POST /wallets/withdraw', async () => {
    const mockRes = {
      id: 'payout-1',
      amount: 200000,
      status: 'PENDING',
    }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockRes)

    const res = await requestWithdrawal({
      walletType: 'BUYER',
      amount: 200000,
      bankCode: 'VCB',
      bankAccountNumber: '1012345678',
      bankAccountHolder: 'NGUYEN VAN A',
    })
    expect(spy).toHaveBeenCalledWith('/wallets/withdraw', expect.objectContaining({ method: 'POST' }))
    expect(res.id).toBe('payout-1')
    expect(res.status).toBe('PENDING')
  })

  it('getSellerWallet calls /seller/wallet endpoint', async () => {
    const mockWallet = { id: 'w-seller', type: 'SELLER', balance: 15000000, holdBalance: 1000000, availableBalance: 14000000 }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockWallet)

    const res = await getSellerWallet()
    expect(spy).toHaveBeenCalledWith('/seller/wallet', { method: 'GET' })
    expect(res.type).toBe('SELLER')
    expect(res.availableBalance).toBe(14000000)
  })

  it('getSellerTransactions calls GET /seller/wallet/transactions', async () => {
    const mockPage = { content: [{ id: 'tx-s1', amount: 500000 }] }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockPage)

    const res = await getSellerTransactions({ page: 0, size: 20 })
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('/seller/wallet/transactions'), { method: 'GET' })
    expect(res.content).toHaveLength(1)
  })

  it('requestSellerWithdrawal calls POST /seller/wallet/withdraw', async () => {
    const mockRes = { id: 'payout-seller-1', amount: 5000000, status: 'PENDING' }
    const spy = vi.spyOn(client, 'request').mockResolvedValue(mockRes)

    const res = await requestSellerWithdrawal({
      amount: 5000000,
      bankCode: 'MB',
      bankAccountNumber: '9876543210',
      bankAccountHolder: 'NGUYEN VAN A',
    })
    expect(spy).toHaveBeenCalledWith('/seller/wallet/withdraw', expect.objectContaining({ method: 'POST' }))
    expect(res.id).toBe('payout-seller-1')
  })

  it('buyer OTP withdrawal helpers call request-otp, resend-otp, and verify-otp endpoints', async () => {
    const challengeRes = {
      data: {
        walletType: 'BUYER',
        maskedEmail: 'bu***@example.com',
        amount: 300000,
        bankCode: 'VCB',
        bankAccountNumber: '0123456789',
        bankAccountHolder: 'NGUYEN VAN A',
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
      },
    }
    const spy = vi.spyOn(client, 'request').mockResolvedValueOnce(challengeRes)

    const challenge = await requestWithdrawalOtp({
      walletType: 'BUYER',
      amount: 300000,
      bankCode: 'vcb',
      bankAccountNumber: '0123456789',
      bankAccountHolder: 'nguyen van a',
    })
    expect(spy).toHaveBeenCalledWith('/wallets/withdraw/request-otp', expect.objectContaining({ method: 'POST' }))
    expect(challenge.maskedEmail).toBe('bu***@example.com')

    spy.mockResolvedValueOnce(challengeRes)
    await resendWithdrawalOtp('BUYER')
    expect(spy).toHaveBeenCalledWith('/wallets/withdraw/resend-otp', expect.objectContaining({ method: 'POST' }))

    spy.mockResolvedValueOnce({
      data: { id: 'po-otp-1', status: 'COMPLETED', amount: 300000, providerPayoutRef: 'WDR-11223344' },
    })
    const payout = await verifyWithdrawalOtp({ walletType: 'BUYER', otpCode: '654321' })
    expect(spy).toHaveBeenCalledWith('/wallets/withdraw/verify-otp', expect.objectContaining({ method: 'POST' }))
    expect(payout.status).toBe('COMPLETED')
    expect(payout.providerPayoutRef).toBe('WDR-11223344')
  })

  it('seller OTP withdrawal helpers call seller withdraw OTP endpoints', async () => {
    const spy = vi.spyOn(client, 'request').mockResolvedValueOnce({
      data: { walletType: 'SELLER', maskedEmail: 'se***@example.com', amount: 1000000 },
    })

    const challenge = await requestSellerWithdrawalOtp({
      amount: 1000000,
      bankCode: 'MB',
      bankAccountNumber: '9876543210',
      bankAccountHolder: 'STORE OWNER',
    })
    expect(spy).toHaveBeenCalledWith('/seller/wallet/withdraw/request-otp', expect.objectContaining({ method: 'POST' }))
    expect(challenge.walletType).toBe('SELLER')

    spy.mockResolvedValueOnce({ data: { walletType: 'SELLER', resendCooldownSeconds: 60 } })
    await resendSellerWithdrawalOtp()
    expect(spy).toHaveBeenCalledWith('/seller/wallet/withdraw/resend-otp', { method: 'POST' })

    spy.mockResolvedValueOnce({ data: { id: 'po-sel-otp', status: 'COMPLETED', amount: 1000000 } })
    const payout = await verifySellerWithdrawalOtp({ otpCode: '123456' })
    expect(spy).toHaveBeenCalledWith('/seller/wallet/withdraw/verify-otp', expect.objectContaining({ method: 'POST' }))
    expect(payout.status).toBe('COMPLETED')
  })
})
