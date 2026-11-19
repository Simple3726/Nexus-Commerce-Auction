import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BuyerWalletPage from './BuyerWalletPage'
import SellerWalletPage from '../seller/SellerWalletPage'
import WalletTopUpResultPage from './WalletTopUpResultPage'
import { CatalogHeader } from '../../components/layout/CatalogHeader'
import SellerHeader from '../../components/layout/SellerHeader'
import * as walletApi from '../../api/wallet'
import { formatVND } from '../../utils/currency'

vi.mock('../../api/wallet', async () => {
  const actual = await vi.importActual('../../api/wallet')
  return {
    ...actual,
    getMyWallets: vi.fn(),
    getWalletByType: vi.fn(),
    getWalletTransactions: vi.fn(),
    initiateTopUp: vi.fn(),
    verifyVnPayReturnDirect: vi.fn(),
    requestWithdrawal: vi.fn(),
    getMyPayouts: vi.fn(),
    getSellerWallet: vi.fn(),
    getSellerTransactions: vi.fn(),
    requestSellerWithdrawal: vi.fn(),
  }
})

describe('Dual-Wallet UI & Navigation Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  describe('CatalogHeader User Menu - Wallet Link', () => {
    it('renders "Ví của tôi" in user avatar dropdown menu', async () => {
      const mockUser = {
        id: 'user-1',
        name: 'Nguyen Van A',
        email: 'buyer@nexus.io',
        role: 'BUYER',
      }

      render(<CatalogHeader user={mockUser} />)

      // Open avatar dropdown by clicking profile trigger
      const userBtn = screen.getByTitle('Menu tài khoản')
      expect(userBtn).toBeInTheDocument()
      fireEvent.click(userBtn)

      // Expect "Ví của tôi" to be present with href="/wallet"
      const walletLink = screen.getByText('Ví của tôi')
      expect(walletLink).toBeInTheDocument()
      expect(walletLink.closest('a')).toHaveAttribute('href', '/wallet')
    })
  })

  describe('SellerHeader Navigation - Revenue Wallet', () => {
    it('renders "Ví doanh thu" tab and dropdown option', () => {
      localStorage.setItem(
        'nexus_user',
        JSON.stringify({
          id: 'seller-1',
          name: 'Store Owner',
          role: 'SELLER',
          storeName: 'Nexus Tech Store',
        })
      )

      render(<SellerHeader activeTab="wallet" />)

      // Tab in navigation bar
      const walletTabs = screen.getAllByText('Ví doanh thu')
      expect(walletTabs.length).toBeGreaterThanOrEqual(1)

      // In avatar dropdown
      const avatarBtn = screen.getByTitle('Tài khoản người bán')
      fireEvent.click(avatarBtn)

      const dropdownWalletBtn = screen.getAllByRole('button', { name: /Ví doanh thu/i })
      expect(dropdownWalletBtn.length).toBeGreaterThanOrEqual(1)
    })
  })

  describe('BuyerWalletPage', () => {
    it('renders balances, tabs and transaction items', async () => {
      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-12345',
        type: 'BUYER',
        balance: 1500000,
        availableBalance: 1200000,
        holdBalance: 300000,
        currency: 'VND',
        status: 'ACTIVE',
      })

      walletApi.getWalletTransactions.mockResolvedValue({
        content: [
          {
            id: 'tx-1',
            type: 'CREDIT',
            amount: 500000,
            balanceAfter: 1500000,
            referenceType: 'TOP_UP',
            description: 'Nạp tiền ví VNPAY',
            createdAt: '2026-11-10T08:00:00Z',
          },
        ],
        totalElements: 1,
      })

      walletApi.getMyPayouts.mockResolvedValue({
        content: [],
        totalElements: 0,
      })

      render(<BuyerWalletPage />)

      // Verify Page Title
      expect(screen.getByText('Ví Cá Nhân Người Mua')).toBeInTheDocument()

      // Verify Balances rendered
      await waitFor(() => {
        expect(screen.getAllByText(formatVND(1200000)).length).toBeGreaterThanOrEqual(1) // available
        expect(screen.getAllByText(formatVND(300000)).length).toBeGreaterThanOrEqual(1) // hold
      })

      // Check tab switching to Nạp tiền
      const topUpTab = screen.getByRole('tab', { name: /Nạp tiền qua VNPAY/i })
      fireEvent.click(topUpTab)

      expect(screen.getByText(/Nạp tiền vào Ví Người Mua qua Cổng VNPAY/i)).toBeInTheDocument()
      expect(screen.queryByText(/Thông tin Thẻ Test VNPay Sandbox/i)).toBeNull()
      expect(screen.queryByText('9704198526191432198')).toBeNull()
    })

    it('allows seller user to dismiss the seller wallet cross-link banner', async () => {
      localStorage.setItem(
        'nexus_user',
        JSON.stringify({
          id: 'user-seller-1',
          name: 'Nguyen Van A',
          role: 'SELLER',
        })
      )

      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-12345',
        type: 'BUYER',
        balance: 1000000,
        availableBalance: 1000000,
        holdBalance: 0,
        currency: 'VND',
        status: 'ACTIVE',
      })
      walletApi.getWalletTransactions.mockResolvedValue({ content: [], totalElements: 0 })
      walletApi.getMyPayouts.mockResolvedValue({ content: [], totalElements: 0 })

      render(<BuyerWalletPage />)

      // Banner should be visible initially
      expect(screen.getByText(/Tài khoản của bạn đã được duyệt làm/i)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Mở Ví Người Bán/i })).toBeInTheDocument()

      // Click small top-right dismiss button
      const closeBtn = screen.getByTitle('Đóng thông báo này')
      fireEvent.click(closeBtn)

      // Banner is hidden and saved to localStorage
      expect(screen.queryByText(/Tài khoản của bạn đã được duyệt làm/i)).toBeNull()
      expect(localStorage.getItem('nexus_dismiss_seller_wallet_banner')).toBe('true')
    })
  })

  describe('SellerWalletPage', () => {
    it('renders store revenue wallet, balances and withdrawal options', async () => {
      walletApi.getSellerWallet.mockResolvedValue({
        id: 'w-seller-67890',
        type: 'SELLER',
        balance: 8500000,
        availableBalance: 6000000,
        holdBalance: 2500000,
        currency: 'VND',
        status: 'ACTIVE',
      })

      walletApi.getSellerTransactions.mockResolvedValue({
        content: [
          {
            id: 'tx-sel-1',
            type: 'CREDIT',
            amount: 1200000,
            balanceAfter: 6000000,
            referenceType: 'ORDER_REVENUE',
            description: 'Doanh thu đơn hàng #ORD-999',
            createdAt: '2026-11-09T14:30:00Z',
          },
        ],
        totalElements: 1,
      })

      walletApi.getMyPayouts.mockResolvedValue({
        content: [],
        totalElements: 0,
      })

      render(<SellerWalletPage />)

      // Verify Page Title
      expect(screen.getByText('Ví Doanh Thu Gian Hàng')).toBeInTheDocument()

      // Verify Available Revenue and Hold Revenue
      await waitFor(() => {
        expect(screen.getAllByText(formatVND(6000000)).length).toBeGreaterThanOrEqual(1)
        expect(screen.getAllByText(formatVND(2500000)).length).toBeGreaterThanOrEqual(1)
      })

      // Switch to Withdraw tab
      const withdrawTab = screen.getByRole('button', { name: /Rút doanh thu về Ngân hàng/i })
      fireEvent.click(withdrawTab)

      expect(screen.getByText('Tạo yêu cầu rút doanh thu về Ngân hàng')).toBeInTheDocument()
      expect(screen.getByText(/Doanh thu có thể rút ngay:/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Tất cả \(100%\)/i })).toBeInTheDocument()
    })
  })

  describe('WalletTopUpResultPage', () => {
    it('renders successful payment result card with amount and navigation buttons', async () => {
      window.history.pushState(
        {},
        '',
        '/wallet/top-up-result?status=success&txnRef=TOPUP_BUYER_9999&responseCode=00&amount=500000&bankCode=NCB'
      )

      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-1',
        availableBalance: 1500000,
      })

      render(<WalletTopUpResultPage />)

      expect(screen.getByText('Nạp tiền vào Ví thành công!')).toBeInTheDocument()
      expect(screen.getByText('+500.000 đ')).toBeInTheDocument()
      expect(screen.getByText('TOPUP_BUYER_9999')).toBeInTheDocument()

      const backBtn = screen.getByRole('button', { name: /Về Ví Của Tôi/i })
      expect(backBtn).toBeInTheDocument()

      const exploreBtn = screen.getByRole('button', { name: /Khám phá Mua sắm & Đấu giá/i })
      expect(exploreBtn).toBeInTheDocument()
    })

    it('renders failure payment result card when status is failed', async () => {
      window.history.pushState(
        {},
        '',
        '/wallet/top-up-result?status=failed&txnRef=TOPUP_BUYER_8888&responseCode=24'
      )

      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-1',
        availableBalance: 1000000,
      })

      render(<WalletTopUpResultPage />)

      expect(screen.getByText('Nạp tiền không thành công')).toBeInTheDocument()
      expect(screen.getByText(/Giao dịch nạp tiền đã bị hủy bởi người dùng/i)).toBeInTheDocument()

      const retryBtn = screen.getByRole('button', { name: /Thử nạp lại/i })
      expect(retryBtn).toBeInTheDocument()
    })

    it('renders return-to-auction button when nexus_return_to_auction is stored and navigates back on click', async () => {
      window.nexusNavigate = vi.fn()
      sessionStorage.setItem(
        'nexus_return_to_auction',
        JSON.stringify({ path: '/auctions/auc-99', title: 'Rolex Submariner' })
      )
      window.history.pushState(
        {},
        '',
        '/wallet/top-up-result?status=success&txnRef=TOPUP_BUYER_7777&responseCode=00&amount=2000000&bankCode=NCB'
      )

      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-1',
        availableBalance: 3500000,
      })

      render(<WalletTopUpResultPage />)

      const returnBtn = screen.getByRole('button', {
        name: /Quay lại phòng đấu giá \(Rolex Submariner\)/i,
      })
      expect(returnBtn).toBeInTheDocument()

      fireEvent.click(returnBtn)
      expect(sessionStorage.getItem('nexus_return_to_auction')).toBeNull()
      expect(window.nexusNavigate).toHaveBeenCalledWith('/auctions/auc-99')
      delete window.nexusNavigate
    })
  })
})
