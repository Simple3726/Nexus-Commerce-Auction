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
  getSellerWallet,
  getSellerTransactions,
  requestSellerWithdrawal,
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
    expect(spy).toHaveBeenCalledWith('/wallets/me/BUYER', { method: 'GET' })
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
})
