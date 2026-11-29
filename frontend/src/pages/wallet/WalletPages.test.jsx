import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BuyerWalletPage from './BuyerWalletPage'
import SellerWalletPage from '../seller/SellerWalletPage'
import WalletTopUpResultPage from './WalletTopUpResultPage'
import { CatalogHeader } from '../../components/layout/CatalogHeader'
import SellerHeader from '../../components/layout/SellerHeader'
import * as walletApi from '../../api/wallet'
import { formatVND } from '../../utils/currency'
import { store, setBuyerWalletCache, resetReduxStore } from '../../store'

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
    requestWithdrawalOtp: vi.fn(),
    resendWithdrawalOtp: vi.fn(),
    verifyWithdrawalOtp: vi.fn(),
    getMyPayouts: vi.fn(),
    getSellerWallet: vi.fn(),
    getSellerTransactions: vi.fn(),
    requestSellerWithdrawal: vi.fn(),
    requestSellerWithdrawalOtp: vi.fn(),
    resendSellerWithdrawalOtp: vi.fn(),
    verifySellerWithdrawalOtp: vi.fn(),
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

    it('displays availableBalanceAfter and holdBalanceAfter for AUCTION_DEPOSIT_HOLD statements', async () => {
      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-hold',
        type: 'BUYER',
        balance: 100000000,
        availableBalance: 97200000,
        holdBalance: 2800000,
        currency: 'VND',
        status: 'ACTIVE',
      })

      walletApi.getWalletTransactions.mockResolvedValue({
        content: [
          {
            id: 'tx-deposit-hold',
            direction: 'DEBIT',
            amount: 2800000,
            balanceBefore: 100000000,
            balanceAfter: 100000000,
            holdBalanceBefore: 0,
            holdBalanceAfter: 2800000,
            availableBalanceAfter: 97200000,
            referenceId: 'AUC-1:DEP-1',
            referenceType: 'AUCTION_DEPOSIT_HOLD',
            status: 'COMPLETED',
            description: 'Đặt cọc tham gia đấu giá đồng hồ',
            createdAt: '2026-11-23T08:00:00Z',
          },
        ],
        totalElements: 1,
      })

      walletApi.getMyPayouts.mockResolvedValue({
        content: [],
        totalElements: 0,
      })

      render(<BuyerWalletPage />)

      await waitFor(() => {
        expect(screen.getAllByText(formatVND(97200000)).length).toBeGreaterThanOrEqual(2)
        expect(screen.getAllByText(/Đang giữ:/i).length).toBeGreaterThanOrEqual(1)
        expect(screen.getAllByText('Giữ cọc đấu giá').length).toBeGreaterThanOrEqual(1)
        expect(screen.getAllByText('Hoàn tất').length).toBeGreaterThanOrEqual(1)
      })
    })

    it('shortens UUID:UUID reference IDs cleanly, preserves full value in tooltip/copy, and translates forfeit types', async () => {
      const fullUuidPair = 'a2120000-0000-4000-8000-000000000005:7a99441b-5458-48cc-bad0-861bd8fd7368'

      const writeTextMock = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      })

      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-ref',
        type: 'BUYER',
        balance: 86242900,
        availableBalance: 84442900,
        holdBalance: 1800000,
        currency: 'VND',
        status: 'ACTIVE',
      })

      walletApi.getWalletTransactions.mockResolvedValue({
        content: [
          {
            id: 'tx-forfeit-settle',
            direction: 'DEBIT',
            amount: 1800000,
            balanceAfter: 84442900,
            availableBalanceAfter: 84442900,
            referenceId: fullUuidPair,
            referenceType: 'AUCTION_DEPOSIT_FORFEIT_SETTLE',
            status: 'COMPLETED',
            description: 'Khấu trừ cọc đấu giá do quá hạn thanh toán',
            createdAt: '2026-11-29T11:42:00Z',
          },
          {
            id: 'tx-topup-short',
            direction: 'CREDIT',
            amount: 30000000,
            balanceAfter: 86242900,
            availableBalanceAfter: 86242900,
            referenceId: 'TOPUP_1795950164741_0cc46ea9',
            referenceType: 'TOP_UP',
            status: 'COMPLETED',
            description: 'Nạp tiền ví thành công qua VNPay',
            createdAt: '2026-11-29T11:03:00Z',
          },
          {
            id: 'tx-forfeit-credit',
            direction: 'CREDIT',
            amount: 1800000,
            balanceAfter: 86242900,
            availableBalanceAfter: 86242900,
            referenceId: 'ORD-20261128-4C012BE1',
            referenceType: 'AUCTION_DEPOSIT_FORFEIT_CREDIT',
            status: 'COMPLETED',
            description: 'Nhận tiền bồi thường cọc từ người thắng bỏ cọc',
            createdAt: '2026-11-29T11:45:00Z',
          },
        ],
        totalElements: 3,
      })

      walletApi.getMyPayouts.mockResolvedValue({ content: [], totalElements: 0 })

      render(<BuyerWalletPage />)

      const shortRefs = await screen.findAllByText('#A2120000 · 7A99441B')
      expect(shortRefs.length).toBeGreaterThanOrEqual(2)
      expect(shortRefs[0]).toHaveAttribute('title', fullUuidPair)
      expect(screen.getAllByText('TOPUP_1795950164741_0cc46ea9').length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText('ORD-20261128-4C012BE1').length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText('Khấu trừ cọc đấu giá').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Bồi thường cọc đấu giá').length).toBeGreaterThanOrEqual(1)

      const copyButtons = screen.getAllByRole('button', {
        name: `Sao chép mã tham chiếu ${fullUuidPair}`,
      })
      fireEvent.click(copyButtons[0])

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith(fullUuidPair)
      })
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

    it('opens OTP modal on withdraw submit and verifies 6-digit OTP for buyer wallet', async () => {
      walletApi.getWalletByType.mockResolvedValue({
        id: 'w-buyer-otp',
        type: 'BUYER',
        balance: 1000000,
        availableBalance: 1000000,
        holdBalance: 0,
        currency: 'VND',
        status: 'ACTIVE',
      })
      walletApi.getWalletTransactions.mockResolvedValue({ content: [], totalElements: 0 })
      walletApi.getMyPayouts.mockResolvedValue({ content: [], totalElements: 0 })
      walletApi.requestWithdrawalOtp.mockResolvedValue({
        walletType: 'BUYER',
        maskedEmail: 'bu***@example.com',
        amount: 200000,
        bankCode: 'VCB',
        bankAccountNumber: '0123456789',
        bankAccountHolder: 'NGUYEN VAN A',
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
      })
      walletApi.verifyWithdrawalOtp.mockResolvedValue({
        id: 'po-buyer-1',
        status: 'COMPLETED',
        amount: 200000,
      })

      render(<BuyerWalletPage />)
      await waitFor(() => {
        expect(screen.getAllByText(formatVND(1000000)).length).toBeGreaterThanOrEqual(1)
      })

      fireEvent.click(screen.getByRole('tab', { name: /Rút tiền về Ngân hàng/i }))
      fireEvent.change(screen.getByPlaceholderText('Nhập số tài khoản ngân hàng...'), { target: { value: '0123456789' } })
      fireEvent.change(screen.getByPlaceholderText('VÍ DỤ: NGUYEN VAN A'), { target: { value: 'NGUYEN VAN A' } })
      fireEvent.change(screen.getByPlaceholderText('Tối thiểu 50.000 đ'), { target: { value: '200000' } })
      fireEvent.click(screen.getByRole('button', { name: /Nhận mã OTP xác nhận rút tiền/i }))

      await waitFor(() => {
        expect(walletApi.requestWithdrawalOtp).toHaveBeenCalledWith({
          walletType: 'BUYER',
          amount: 200000,
          bankCode: 'VCB',
          bankAccountNumber: '0123456789',
          bankAccountHolder: 'NGUYEN VAN A',
        })
        expect(screen.getByText('Xác thực OTP rút tiền')).toBeInTheDocument()
      })

      fireEvent.change(screen.getByLabelText(/Nhập mã OTP 6 chữ số/i), { target: { value: '654321' } })
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận rút tiền' }))

      await waitFor(() => {
        expect(walletApi.verifyWithdrawalOtp).toHaveBeenCalledWith({
          walletType: 'BUYER',
          otpCode: '654321',
        })
        expect(screen.queryByText('Xác thực OTP rút tiền')).toBeNull()
      })
    })

    it('ignores previous user cached 0đ wallet and fetches live balance for switched account without F5', async () => {
      window.__ENABLE_REDUX_CACHE_IN_TEST__ = true
      try {
        store.dispatch(
          setBuyerWalletCache({
            data: {
              id: 'w-user-a',
              userId: 'user-a',
              type: 'BUYER',
              balance: 0,
              availableBalance: 0,
              holdBalance: 0,
              currency: 'VND',
              status: 'ACTIVE',
            },
            userId: 'user-a',
          })
        )

        const accountB = {
          id: 'user-b',
          name: 'Nguyễn Thắng',
          email: 'thang@nexus.io',
          role: 'BUYER',
        }
        sessionStorage.setItem('nexus_user', JSON.stringify(accountB))
        localStorage.setItem('nexus_user', JSON.stringify(accountB))

        walletApi.getWalletByType.mockResolvedValue({
          id: 'w-user-b',
          userId: 'user-b',
          type: 'BUYER',
          balance: 7264800,
          availableBalance: 7264800,
          holdBalance: 0,
          currency: 'VND',
          status: 'ACTIVE',
        })
        walletApi.getWalletTransactions.mockResolvedValue({ content: [], totalElements: 0 })
        walletApi.getMyPayouts.mockResolvedValue({ content: [], totalElements: 0 })

        render(<BuyerWalletPage />)

        await waitFor(() => {
          expect(walletApi.getWalletByType).toHaveBeenCalledWith('BUYER')
          expect(screen.getAllByText(formatVND(7264800)).length).toBeGreaterThanOrEqual(2)
        })
      } finally {
        delete window.__ENABLE_REDUX_CACHE_IN_TEST__
        resetReduxStore()
      }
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

    it('requests and verifies OTP when seller submits withdrawal form', async () => {
      walletApi.getSellerWallet.mockResolvedValue({
        id: 'w-seller-otp',
        type: 'SELLER',
        balance: 5000000,
        availableBalance: 5000000,
        holdBalance: 0,
        currency: 'VND',
        status: 'ACTIVE',
      })
      walletApi.getSellerTransactions.mockResolvedValue({ content: [], totalElements: 0 })
      walletApi.getMyPayouts.mockResolvedValue({ content: [], totalElements: 0 })
      walletApi.requestSellerWithdrawalOtp.mockResolvedValue({
        walletType: 'SELLER',
        maskedEmail: 'se***@example.com',
        amount: 500000,
        bankCode: 'VCB',
        bankAccountNumber: '9876543210',
        bankAccountHolder: 'TRAN VAN B',
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
      })
      walletApi.verifySellerWithdrawalOtp.mockResolvedValue({
        id: 'po-sel-otp',
        status: 'COMPLETED',
        amount: 500000,
      })

      render(<SellerWalletPage />)
      await waitFor(() => {
        expect(screen.getAllByText(formatVND(5000000)).length).toBeGreaterThanOrEqual(1)
      })

      fireEvent.click(screen.getByRole('button', { name: /Rút doanh thu về Ngân hàng/i }))
      fireEvent.change(screen.getByPlaceholderText('Ví dụ: 1,000,000'), { target: { value: '500000' } })
      fireEvent.change(screen.getByPlaceholderText('Nhập số tài khoản ngân hàng của bạn'), { target: { value: '9876543210' } })
      fireEvent.change(screen.getByPlaceholderText('Ví dụ: NGUYEN VAN A'), { target: { value: 'TRAN VAN B' } })
      fireEvent.click(screen.getByRole('button', { name: /Nhận mã OTP rút doanh thu/i }))

      await waitFor(() => {
        expect(walletApi.requestSellerWithdrawalOtp).toHaveBeenCalledWith({
          amount: 500000,
          bankCode: 'VCB',
          bankAccountNumber: '9876543210',
          bankAccountHolder: 'TRAN VAN B',
        })
        expect(screen.getByText('Xác thực OTP rút tiền')).toBeInTheDocument()
      })

      fireEvent.change(screen.getByLabelText(/Nhập mã OTP 6 chữ số/i), { target: { value: '123456' } })
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận rút tiền/i }))

      await waitFor(() => {
        expect(walletApi.verifySellerWithdrawalOtp).toHaveBeenCalledWith({ otpCode: '123456' })
      })
    })

    it('filters ESCROW_RELEASE under Doanh thu, WITHDRAWAL under Rút tiền, and omits Phí sàn and T+3', async () => {
      walletApi.getSellerWallet.mockResolvedValue({
        id: 'w-seller-filter',
        type: 'SELLER',
        balance: 5000000,
        availableBalance: 5000000,
        holdBalance: 0,
        currency: 'VND',
        status: 'ACTIVE',
      })
      walletApi.getSellerTransactions.mockResolvedValue({
        content: [
          {
            id: 'tx-escrow-1',
            type: 'CREDIT',
            amount: 6000000,
            balanceAfter: 6000000,
            referenceType: 'ESCROW_RELEASE',
            description: 'Giải ngân ký quỹ đơn #ORD-100',
            createdAt: '2026-11-20T08:00:00Z',
          },
          {
            id: 'tx-withdraw-1',
            type: 'DEBIT',
            amount: -1000000,
            balanceAfter: 5000000,
            referenceType: 'WITHDRAWAL',
            description: 'Rút tiền về VCB',
            createdAt: '2026-11-21T08:00:00Z',
          },
        ],
        totalElements: 2,
      })
      walletApi.getMyPayouts.mockResolvedValue({ content: [], totalElements: 0 })

      render(<SellerWalletPage />)

      await waitFor(() => {
        expect(screen.getByText('Giải ngân ký quỹ đơn #ORD-100')).toBeInTheDocument()
      })
      expect(screen.queryByRole('button', { name: 'Phí sàn' })).not.toBeInTheDocument()
      expect(screen.queryByText(/T\+3/i)).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Doanh thu' }))
      expect(screen.getByText('Giải ngân ký quỹ đơn #ORD-100')).toBeInTheDocument()
      expect(screen.queryByText('Rút tiền về VCB')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Rút tiền' }))
      expect(screen.getByText('Rút tiền về VCB')).toBeInTheDocument()
      expect(screen.queryByText('Giải ngân ký quỹ đơn #ORD-100')).not.toBeInTheDocument()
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
