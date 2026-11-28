import { request } from './client'
import { getAuthUser } from '../utils/auth'

/**
 * Normalizes wallet object into standard UI representation.
 */
export function normalizeWallet(w) {
  if (!w) return null

  const id = w.id || `wal-${Date.now()}`
  const type = (w.type || w.walletType || 'BUYER').toUpperCase()
  const currency = w.currency || 'VND'
  const balance = Number(w.balance ?? 0)
  const holdBalance = Number(w.holdBalance ?? w.hold_balance ?? 0)
  const availableBalance = Number(w.availableBalance ?? w.available_balance ?? (balance - holdBalance))
  const status = (w.status || 'ACTIVE').toUpperCase()
  const createdAt = w.createdAt || w.created_at || new Date().toISOString()

  return {
    id,
    userId: w.userId || w.user_id,
    storeId: w.storeId || w.store_id || null,
    type,
    currency,
    balance,
    holdBalance,
    availableBalance,
    status,
    createdAt,
  }
}

/**
 * Normalizes wallet transaction record.
 */
export function normalizeWalletTransaction(t) {
  if (!t) return null

  const id = t.id || `tx-${Date.now()}`
  const amount = Number(t.amount ?? 0)
  const direction = (t.direction || (amount >= 0 ? 'CREDIT' : 'DEBIT')).toUpperCase()
  const status = (t.status || 'COMPLETED').toUpperCase()
  const referenceType = (t.referenceType || t.reference_type || 'TRANSACTION').toUpperCase()
  const referenceId = t.referenceId || t.reference_id || `REF-${String(id).slice(-8)}`
  const balanceBefore = Number(t.balanceBefore ?? t.balance_before ?? 0)
  const balanceAfter = Number(t.balanceAfter ?? t.balance_after ?? 0)
  const rawHoldBefore = t.holdBalanceBefore ?? t.hold_balance_before
  const rawHoldAfter = t.holdBalanceAfter ?? t.hold_balance_after
  const rawAvailableAfter = t.availableBalanceAfter ?? t.available_balance_after
  const holdBalanceBefore = rawHoldBefore != null ? Number(rawHoldBefore) : null
  const holdBalanceAfter = rawHoldAfter != null ? Number(rawHoldAfter) : null
  const availableBalanceAfter =
    rawAvailableAfter != null
      ? Number(rawAvailableAfter)
      : holdBalanceAfter != null
        ? Math.max(0, balanceAfter - holdBalanceAfter)
        : balanceAfter
  const description = t.description || 'Giao dịch ví NEXUS'
  const createdAt = t.createdAt || t.created_at || new Date().toISOString()

  return {
    id,
    walletId: t.walletId || t.wallet_id,
    referenceId,
    referenceType,
    amount: Math.abs(amount),
    direction,
    balanceBefore,
    balanceAfter,
    holdBalanceBefore,
    holdBalanceAfter,
    availableBalanceAfter,
    status,
    description,
    createdAt,
  }
}

/**
 * Normalizes payout withdrawal request record.
 */
export function normalizePayout(p) {
  if (!p) return null

  const id = p.id || `po-${Date.now()}`
  const amount = Number(p.amount ?? 0)
  const fee = Number(p.fee ?? 0)
  const netAmount = Number(p.netAmount ?? p.net_amount ?? (amount - fee))
  const status = (p.status || 'PENDING').toUpperCase()
  const bankCode = (p.bankCode || p.bank_code || 'VCB').toUpperCase()
  const bankAccountNumber = p.bankAccountNumber || p.bank_account_number || ''
  const bankAccountHolder = p.bankAccountHolder || p.bank_account_holder || ''
  const createdAt = p.createdAt || p.created_at || new Date().toISOString()
  const reviewedAt = p.reviewedAt || p.reviewed_at || p.processedAt || p.processed_at || null
  const rejectionReason = p.rejectionReason || p.rejection_reason || null
  const note = p.note || null
  const providerPayoutRef = p.providerPayoutRef || p.provider_payout_ref || null

  return {
    id,
    walletId: p.walletId || p.wallet_id,
    userId: p.userId || p.user_id,
    walletType: (p.walletType || p.wallet_type || 'BUYER').toUpperCase(),
    amount,
    fee,
    netAmount,
    bankCode,
    bankAccountNumber,
    bankAccountHolder,
    status,
    providerPayoutRef,
    note,
    createdAt,
    reviewedAt,
    rejectionReason,
  }
}

// Fallback seed data for local preview / offline demo
const SEED_BUYER_WALLET = {
  id: 'e1f11111-2222-3333-4444-555555555555',
  type: 'BUYER',
  currency: 'VND',
  balance: 2500000,
  holdBalance: 500000,
  availableBalance: 2000000,
  status: 'ACTIVE',
  createdAt: '2026-11-05T09:00:00Z',
}

const SEED_SELLER_WALLET = {
  id: 'e2f22222-3333-4444-5555-666666666666',
  type: 'SELLER',
  currency: 'VND',
  balance: 18500000,
  holdBalance: 2500000,
  availableBalance: 16000000,
  status: 'ACTIVE',
  createdAt: '2026-11-05T10:45:00Z',
}

const SEED_TRANSACTIONS = [
  {
    id: 'tx-001',
    referenceId: 'TOPUP_VNPay_14000123',
    referenceType: 'TOP_UP',
    amount: 1000000,
    direction: 'CREDIT',
    balanceBefore: 1500000,
    balanceAfter: 2500000,
    status: 'COMPLETED',
    description: 'Nạp tiền ví thành công qua VNPAY (Ngân hàng: NCB)',
    createdAt: '2026-11-08T14:30:00Z',
  },
  {
    id: 'tx-002',
    referenceId: 'AUC-HOLD-9921',
    referenceType: 'AUCTION_HOLD',
    amount: 500000,
    direction: 'DEBIT',
    balanceBefore: 2500000,
    balanceAfter: 2500000,
    holdBalanceBefore: 0,
    holdBalanceAfter: 500000,
    availableBalanceAfter: 2000000,
    status: 'COMPLETED',
    description: 'Tạm giữ tiền cọc tham gia đấu giá Lô #9921',
    createdAt: '2026-11-07T10:15:00Z',
  },
  {
    id: 'tx-003',
    referenceId: 'ORD_PAY_8812',
    referenceType: 'ORDER_PAYMENT',
    amount: 350000,
    direction: 'DEBIT',
    balanceBefore: 2850000,
    balanceAfter: 2500000,
    status: 'COMPLETED',
    description: 'Thanh toán đơn hàng #ORD-8812 qua ví NEXUS',
    createdAt: '2026-11-06T16:20:00Z',
  },
]

/**
 * Get all wallets owned by current authenticated user.
 * Endpoints: GET /api/v1/wallets/me
 */
export async function getMyWallets() {
  try {
    const res = await request('/wallets/me', { method: 'GET' })
    const list = Array.isArray(res) ? res : res?.data || (Array.isArray(res?.items) ? res.items : [])
    if (Array.isArray(list) && list.length > 0) {
      return list.map(normalizeWallet)
    }
  } catch (err) {
    console.info('getMyWallets offline fallback:', err?.message || err)
  }

  // Graceful fallback for offline demo
  const user = getAuthUser()
  const isSeller = user?.role === 'SELLER'
  return isSeller ? [normalizeWallet(SEED_BUYER_WALLET), normalizeWallet(SEED_SELLER_WALLET)] : [normalizeWallet(SEED_BUYER_WALLET)]
}

/**
 * Get a specific wallet by type ('BUYER' or 'SELLER').
 * Endpoints: GET /api/v1/wallets/me/{type}
 */
export async function getWalletByType(walletType = 'BUYER', { allowFallback = true, noCache = true } = {}) {
  const normType = walletType.toUpperCase()
  try {
    const res = await request(`/wallets/me/${normType}`, { method: 'GET', noCache })
    const rawData = res?.data || res
    if (rawData && rawData.type) {
      return normalizeWallet(rawData)
    }
    if (!allowFallback) {
      throw new Error(`Không nhận được dữ liệu ví ${normType} từ máy chủ.`)
    }
  } catch (err) {
    if (!allowFallback) {
      throw err
    }
    console.info(`getWalletByType(${normType}) offline fallback:`, err?.message || err)
  }

  return normalizeWallet(normType === 'SELLER' ? SEED_SELLER_WALLET : SEED_BUYER_WALLET)
}

/**
 * Get wallet transactions history.
 * Endpoints: GET /api/v1/wallets/me/{type}/transactions
 */
export async function getWalletTransactions(walletType = 'BUYER', { page = 0, size = 20 } = {}) {
  const normType = walletType.toUpperCase()
  try {
    const res = await request(`/wallets/me/${normType}/transactions?page=${page}&size=${size}`, { method: 'GET' })
    const content = res?.data?.content || res?.content || (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
    const totalElements = res?.data?.totalElements ?? res?.totalElements ?? content.length
    const totalPages = res?.data?.totalPages ?? res?.totalPages ?? 1

    return {
      content: content.map(normalizeWalletTransaction),
      totalElements,
      totalPages,
      page,
      size,
    }
  } catch (err) {
    console.info(`getWalletTransactions(${normType}) offline fallback:`, err?.message || err)
  }

  return {
    content: SEED_TRANSACTIONS.map(normalizeWalletTransaction),
    totalElements: SEED_TRANSACTIONS.length,
    totalPages: 1,
    page: 0,
    size: 20,
  }
}

/**
 * Initiate VNPay Top-up session.
 * Endpoints: POST /api/v1/wallets/top-up
 */
export async function initiateTopUp({ amount, walletType = 'BUYER', bankCode = '' }) {
  const payload = {
    amount: Number(amount),
    walletType: walletType.toUpperCase(),
  }
  if (bankCode && bankCode.trim()) {
    payload.bankCode = bankCode.trim()
  }

  const res = await request('/wallets/top-up', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  return res?.data || res
}

/**
 * Verify VNPay return query parameters directly from frontend.
 * Endpoints: POST /api/v1/wallets/top-up/vnpay-verify
 */
export async function verifyVnPayReturnDirect(queryParams) {
  const res = await request('/wallets/top-up/vnpay-verify', {
    method: 'POST',
    body: JSON.stringify(queryParams),
  })

  return res?.data ? normalizeWallet(res.data) : normalizeWallet(res)
}

/**
 * Request wallet withdrawal (Payout to bank account).
 * Endpoints: POST /api/v1/wallets/withdraw
 */
export async function requestWithdrawal({
  walletType = 'BUYER',
  amount,
  bankCode,
  bankAccountNumber,
  bankAccountHolder,
}) {
  const payload = {
    walletType: walletType.toUpperCase(),
    amount: Number(amount),
    bankCode: (bankCode || '').trim().toUpperCase(),
    bankAccountNumber: String(bankAccountNumber || '').trim(),
    bankAccountHolder: String(bankAccountHolder || '').trim().toUpperCase(),
  }

  const res = await request('/wallets/withdraw', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const rawData = res?.data || res
  return normalizePayout(rawData)
}

function normalizeWithdrawOtpChallenge(raw) {
  const data = raw?.data || raw || {}
  return {
    walletType: (data.walletType || data.wallet_type || 'BUYER').toUpperCase(),
    maskedEmail: data.maskedEmail || data.masked_email || '',
    amount: Number(data.amount ?? 0),
    bankCode: (data.bankCode || data.bank_code || '').toUpperCase(),
    bankAccountNumber: data.bankAccountNumber || data.bank_account_number || '',
    bankAccountHolder: data.bankAccountHolder || data.bank_account_holder || '',
    expiresInSeconds: Number(data.expiresInSeconds ?? data.expires_in_seconds ?? 300),
    resendCooldownSeconds: Number(data.resendCooldownSeconds ?? data.resend_cooldown_seconds ?? 60),
  }
}

/**
 * Step 1 of self-service withdrawal: request a 6-digit Email OTP.
 * Endpoints: POST /api/v1/wallets/withdraw/request-otp
 */
export async function requestWithdrawalOtp({
  walletType = 'BUYER',
  amount,
  bankCode,
  bankAccountNumber,
  bankAccountHolder,
}) {
  const payload = {
    walletType: walletType.toUpperCase(),
    amount: Number(amount),
    bankCode: (bankCode || '').trim().toUpperCase(),
    bankAccountNumber: String(bankAccountNumber || '').trim(),
    bankAccountHolder: String(bankAccountHolder || '').trim().toUpperCase(),
  }

  const res = await request('/wallets/withdraw/request-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  return normalizeWithdrawOtpChallenge(res)
}

/**
 * Resend withdrawal Email OTP for an active pending withdrawal session.
 * Endpoints: POST /api/v1/wallets/withdraw/resend-otp
 */
export async function resendWithdrawalOtp(walletType = 'BUYER') {
  const res = await request('/wallets/withdraw/resend-otp', {
    method: 'POST',
    body: JSON.stringify({ walletType: walletType.toUpperCase() }),
  })

  return normalizeWithdrawOtpChallenge(res)
}

/**
 * Step 2 of self-service withdrawal: verify 6-digit Email OTP and execute immediate payout.
 * Endpoints: POST /api/v1/wallets/withdraw/verify-otp
 */
export async function verifyWithdrawalOtp({ walletType = 'BUYER', otpCode }) {
  const res = await request('/wallets/withdraw/verify-otp', {
    method: 'POST',
    body: JSON.stringify({
      walletType: walletType.toUpperCase(),
      otpCode: String(otpCode || '').trim(),
    }),
  })

  const rawData = res?.data || res
  return normalizePayout(rawData)
}

/**
 * Step 1 of seller self-service withdrawal: request Email OTP.
 * Endpoints: POST /api/v1/seller/wallet/withdraw/request-otp
 */
export async function requestSellerWithdrawalOtp({
  amount,
  bankCode,
  bankAccountNumber,
  bankAccountHolder,
}) {
  const payload = {
    walletType: 'SELLER',
    amount: Number(amount),
    bankCode: (bankCode || '').trim().toUpperCase(),
    bankAccountNumber: String(bankAccountNumber || '').trim(),
    bankAccountHolder: String(bankAccountHolder || '').trim().toUpperCase(),
  }

  const res = await request('/seller/wallet/withdraw/request-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  return normalizeWithdrawOtpChallenge(res)
}

/**
 * Resend seller withdrawal Email OTP.
 * Endpoints: POST /api/v1/seller/wallet/withdraw/resend-otp
 */
export async function resendSellerWithdrawalOtp() {
  const res = await request('/seller/wallet/withdraw/resend-otp', {
    method: 'POST',
  })

  return normalizeWithdrawOtpChallenge(res)
}

/**
 * Step 2 of seller self-service withdrawal: verify Email OTP.
 * Endpoints: POST /api/v1/seller/wallet/withdraw/verify-otp
 */
export async function verifySellerWithdrawalOtp({ otpCode }) {
  const res = await request('/seller/wallet/withdraw/verify-otp', {
    method: 'POST',
    body: JSON.stringify({
      walletType: 'SELLER',
      otpCode: String(otpCode || '').trim(),
    }),
  })

  const rawData = res?.data || res
  return normalizePayout(rawData)
}

/**
 * Get user's withdrawal payout requests history.
 * Endpoints: GET /api/v1/wallets/payouts/me
 */
export async function getMyPayouts({ page = 0, size = 20 } = {}) {
  try {
    const res = await request(`/wallets/payouts/me?page=${page}&size=${size}`, { method: 'GET' })
    const content = res?.data?.content || res?.content || (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
    const totalElements = res?.data?.totalElements ?? res?.totalElements ?? content.length
    const totalPages = res?.data?.totalPages ?? res?.totalPages ?? 1

    return {
      content: content.map(normalizePayout),
      totalElements,
      totalPages,
      page,
      size,
    }
  } catch (err) {
    console.info('getMyPayouts offline fallback:', err?.message || err)
    return {
      content: [],
      totalElements: 0,
      totalPages: 1,
      page: 0,
      size: 20,
    }
  }
}

/**
 * ============================================================================
 * SELLER STORE WALLET APIs (SELLER HUB)
 * ============================================================================
 */

/**
 * Get seller's store revenue wallet.
 * Endpoints: GET /api/v1/seller/wallet
 */
export async function getSellerWallet() {
  try {
    const res = await request('/seller/wallet', { method: 'GET' })
    const rawData = res?.data || res
    if (rawData && (rawData.id || rawData.balance !== undefined)) {
      return normalizeWallet(rawData)
    }
  } catch (err) {
    console.info('getSellerWallet offline fallback:', err?.message || err)
  }

  return normalizeWallet(SEED_SELLER_WALLET)
}

/**
 * Get seller wallet transactions history.
 * Endpoints: GET /api/v1/seller/wallet/transactions
 */
export async function getSellerTransactions({ page = 0, size = 20 } = {}) {
  try {
    const res = await request(`/seller/wallet/transactions?page=${page}&size=${size}`, { method: 'GET' })
    const content = res?.data?.content || res?.content || (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
    const totalElements = res?.data?.totalElements ?? res?.totalElements ?? content.length
    const totalPages = res?.data?.totalPages ?? res?.totalPages ?? 1

    return {
      content: content.map(normalizeWalletTransaction),
      totalElements,
      totalPages,
      page,
      size,
    }
  } catch (err) {
    console.info('getSellerTransactions offline fallback:', err?.message || err)
  }

  return {
    content: [
      {
        id: 'tx-sel-01',
        referenceId: 'DISBURSE_ORD_9841',
        referenceType: 'ORDER_SETTLEMENT',
        amount: 3200000,
        direction: 'CREDIT',
        balanceBefore: 12800000,
        balanceAfter: 16000000,
        status: 'COMPLETED',
        description: 'Giải ngân ký quỹ thành công đơn hàng hoàn tất #ORD-9841',
        createdAt: '2026-11-09T08:20:00Z',
      },
      {
        id: 'tx-sel-02',
        referenceId: 'ESCROW_HOLD_ORD_9912',
        referenceType: 'ESCROW_HOLD',
        amount: 2500000,
        direction: 'CREDIT',
        balanceBefore: 16000000,
        balanceAfter: 18500000,
        status: 'HOLDING',
        description: 'Ký quỹ doanh thu đơn hàng #ORD-9912 (Chờ khách nhận hàng)',
        createdAt: '2026-11-08T15:40:00Z',
      },
    ].map(normalizeWalletTransaction),
    totalElements: 2,
    totalPages: 1,
    page: 0,
    size: 20,
  }
}

/**
 * Seller requests revenue withdrawal to bank account.
 * Endpoints: POST /api/v1/seller/wallet/withdraw
 */
export async function requestSellerWithdrawal({
  amount,
  bankCode,
  bankAccountNumber,
  bankAccountHolder,
}) {
  const payload = {
    amount: Number(amount),
    bankCode: (bankCode || '').trim().toUpperCase(),
    bankAccountNumber: String(bankAccountNumber || '').trim(),
    bankAccountHolder: String(bankAccountHolder || '').trim().toUpperCase(),
  }

  const res = await request('/seller/wallet/withdraw', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const rawData = res?.data || res
  return normalizePayout(rawData)
}
