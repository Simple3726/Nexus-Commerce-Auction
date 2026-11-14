import { useEffect, useState, useMemo } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { formatVND } from '../../utils/currency';
import { navigate } from '../../utils/navigation';
import { getLatestPaymentByOrderId, isPaymentSuccess } from '../../api/payments';
import { getAccessToken } from '../../api/client';
import {
  clearPendingPurchasedItems,
  getCheckoutSelection,
  getPendingPurchasedItems,
  hasProcessedOrderCleanup,
  loadCartFromServer,
  markOrderCleanupProcessed,
  removePurchasedItemsLocally,
} from '../../utils/cart';
import { Card, Button } from '../../components/ui';

const VNPAY_CODE_MESSAGES = {
  '00': 'Giao dịch thành công. Đơn hàng đã được xác nhận thanh toán an toàn.',
  '07': 'Trừ tiền thành công. Giao dịch bị nghi ngờ bất thường hoặc đang được kiểm duyệt.',
  '09': 'Thẻ/Tài khoản của khách hàng chưa đăng ký dịch vụ InternetBanking tại ngân hàng.',
  '10': 'Khách hàng xác thực thông tin thẻ/tài khoản không đúng quá 3 lần.',
  '11': 'Đã hết hạn chờ thanh toán. Vui lòng thực hiện lại giao dịch.',
  '12': 'Thẻ/Tài khoản của khách hàng bị khóa.',
  '13': 'Quý khách nhập sai mật khẩu xác thực OTP. Vui lòng thực hiện lại.',
  '24': 'Giao dịch bị hủy bởi khách hàng.',
  '51': 'Tài khoản của quý khách không đủ số dư để thực hiện giao dịch.',
  '65': 'Tài khoản của quý khách đã vượt quá hạn mức giao dịch trong ngày.',
  '75': 'Ngân hàng thanh toán đang bảo trì. Vui lòng thử lại sau.',
  '79': 'Khách hàng nhập sai mật khẩu thanh toán quá số lần quy định.',
  '99': 'Giao dịch không thành công hoặc phát sinh lỗi xử lý.',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const PaymentResultPage = () => {
  // Parse query parameters from URL (supports both backend redirect and direct VNPAY return)
  const queryParams = useMemo(() => {
    if (typeof window === 'undefined') return {};
    const search = window.location.search;
    const params = new URLSearchParams(search);

    const vnpCode = params.get('code') || params.get('vnp_ResponseCode') || '';
    const vnpTxnRef = params.get('providerRef') || params.get('vnp_TxnRef') || '';
    const vnpAmountRaw = params.get('vnp_Amount');
    let parsedAmount = params.get('amount') || '';
    if (!parsedAmount && vnpAmountRaw) {
      const num = Number(vnpAmountRaw);
      parsedAmount = Number.isFinite(num) ? String(num / 100) : '';
    }

    const rawOrderNum = params.get('orderNumber');
    const orderNumber =
      rawOrderNum ||
      (vnpTxnRef.includes('_') ? vnpTxnRef.substring(0, vnpTxnRef.lastIndexOf('_')) : vnpTxnRef) ||
      '';

    const rawSuccess = params.get('success');
    const isSuccess =
      rawSuccess !== null && rawSuccess !== undefined
        ? rawSuccess === 'true'
        : vnpCode === '00';

    return {
      orderId: params.get('orderId') || '',
      orderNumber,
      providerRef: vnpTxnRef,
      amount: parsedAmount,
      status: params.get('status') || (isSuccess ? 'SUCCEEDED' : 'FAILED'),
      success: isSuccess,
      code: vnpCode || (isSuccess ? '00' : '99'),
      bankCode: params.get('vnp_BankCode') || '',
      transactionNo: params.get('vnp_TransactionNo') || '',
    };
  }, []);

  const isUuidOrderId = UUID_REGEX.test(queryParams.orderId || '');
  const [paymentData, setPaymentData] = useState(null);
  const [loading, setLoading] = useState(() => isUuidOrderId);

  useEffect(() => {
    let active = true;

    async function loadServerPayment() {
      if (!queryParams.orderId || !isUuidOrderId) {
        setLoading(false);
        return;
      }

      try {
        const detail = await getLatestPaymentByOrderId(queryParams.orderId);
        if (active && detail) {
          setPaymentData(detail);
        }
      } catch (err) {
        console.warn('Unable to fetch latest payment from server:', err);
      }
      if (active) setLoading(false);
    }

    loadServerPayment();
    return () => {
      active = false;
    };
  }, [queryParams.orderId, isUuidOrderId]);

  const isSuccess = useMemo(() => {
    if (paymentData) {
      return isPaymentSuccess(paymentData);
    }
    if (isUuidOrderId) {
      return false;
    }
    return queryParams.success === true || queryParams.code === '00';
  }, [paymentData, isUuidOrderId, queryParams]);

  // Prioritize backend cart state after order placement; fall back to local purchased-item cleanup only when unauthenticated
  useEffect(() => {
    if (loading || !isSuccess) return;

    const orderKey = queryParams.orderId || queryParams.providerRef || '';
    if (!orderKey) return;

    const alreadyProcessed = hasProcessedOrderCleanup(orderKey);

    if (getAccessToken()) {
      loadCartFromServer()
        .then(() => {
          if (!alreadyProcessed) {
            clearPendingPurchasedItems(queryParams.orderId);
            markOrderCleanupProcessed(orderKey);
          }
        })
        .catch(() => {});
      return;
    }

    if (!alreadyProcessed) {
      const pendingItems = getPendingPurchasedItems(queryParams.orderId);
      if (pendingItems.length > 0) {
        removePurchasedItemsLocally(pendingItems);
        clearPendingPurchasedItems(queryParams.orderId);
      } else {
        const selection = getCheckoutSelection();
        if (selection?.orderId && selection.orderId === queryParams.orderId && Array.isArray(selection.items) && selection.items.length > 0) {
          removePurchasedItemsLocally(selection.items);
        }
      }
      markOrderCleanupProcessed(orderKey);
    }
  }, [loading, isSuccess, queryParams.orderId, queryParams.providerRef]);

  const displayOrderRef =
    (queryParams.orderNumber && !queryParams.orderNumber.startsWith('#') ? `#${queryParams.orderNumber}` : queryParams.orderNumber) ||
    (paymentData?.orderId ? `#ORD-${paymentData.orderId.slice(0, 8)}` : '') ||
    (queryParams.orderId ? `#ORD-${queryParams.orderId.slice(0, 8)}` : '') ||
    (queryParams.providerRef ? `#${queryParams.providerRef.replace(/_\d+$/, '')}` : '') ||
    '#NEXUS-ORDER';

  const displayAmount = Number(queryParams.amount) || Number(paymentData?.amount) || 0;
  const displayCode = queryParams.code || paymentData?.failureCode || (isSuccess ? '00' : '99');
  const displayMessage = VNPAY_CODE_MESSAGES[displayCode] || (isSuccess ? 'Giao dịch thanh toán thành công.' : 'Giao dịch thanh toán không thành công.');
  const displayProviderRef = queryParams.providerRef || paymentData?.providerRef || 'Không có';

  return (
    <div className="min-h-screen bg-background flex flex-col font-sans text-on-surface antialiased selection:bg-brand/20 selection:text-brand">
      <CatalogHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {loading ? (
          <Card className="p-12 shadow-sm text-center animate-pulse rounded-3xl border-line bg-surface-container-lowest">
            <div className="w-16 h-16 rounded-full bg-surface-container-high mx-auto mb-4" />
            <div className="h-6 bg-surface-container-high rounded w-1/2 mx-auto mb-3" />
            <div className="h-4 bg-surface-container rounded w-1/3 mx-auto" />
          </Card>
        ) : (
          /* Hero Card using shadcn Card */
          <Card className="p-6 sm:p-10 shadow-sm text-center rounded-3xl border-line bg-surface-container-lowest">
            {/* Status Icon */}
            <div className="mx-auto mb-6 flex items-center justify-center">
              {isSuccess ? (
                <div className="w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center shadow-xs">
                  <span className="material-symbols-outlined text-[44px] font-bold">check_circle</span>
                </div>
              ) : (
                <div className="w-20 h-20 rounded-full bg-rose-50 border-2 border-rose-500 text-rose-600 flex items-center justify-center shadow-xs">
                  <span className="material-symbols-outlined text-[44px] font-bold">cancel</span>
                </div>
              )}
            </div>

            {/* Heading */}
            <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              {isSuccess ? 'Thanh toán thành công qua VNPAY' : 'Thanh toán không thành công'}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-secondary max-w-2xl mx-auto">
              {displayMessage}
            </p>


            {/* Transaction Metadata Section */}
            <div className="mt-8 bg-surface-container-low rounded-2xl border border-line p-5 sm:p-6 text-left">
              <h2 className="text-xs font-bold uppercase tracking-wider text-secondary mb-4">
                Chi tiết giao dịch VNPAY
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="pb-3 sm:pb-0 border-b sm:border-b-0 border-line">
                  <span className="text-xs text-secondary block">Mã đơn hàng</span>
                  <span className="font-mono font-bold text-on-surface text-base">{displayOrderRef}</span>
                </div>

                <div className="pb-3 sm:pb-0 border-b sm:border-b-0 border-line">
                  <span className="text-xs text-secondary block">Số tiền giao dịch</span>
                  <span className="font-extrabold text-brand text-lg">{formatVND(displayAmount)}</span>
                </div>

                <div className="pt-2 border-t border-line sm:border-t-0">
                  <span className="text-xs text-secondary block">Cổng thanh toán</span>
                  <span className="font-semibold text-on-surface flex items-center gap-1.5 mt-0.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-blue-600"></span>
                    Cổng thanh toán VNPAY Sandbox
                  </span>
                </div>

                <div className="pt-2 border-t border-line sm:border-t-0">
                  <span className="text-xs text-secondary block">Mã tham chiếu GD (vnp_TxnRef)</span>
                  <span className="font-mono text-xs font-semibold text-secondary break-all">{displayProviderRef}</span>
                </div>
              </div>
            </div>

            {/* Escrow Guarantee Notice */}
            <div className="mt-6 flex items-center justify-center gap-2 text-xs text-secondary">
              <span className="material-symbols-outlined text-[16px] text-emerald-600">verified_user</span>
              <span>Khoản tiền được bảo đảm an toàn qua tài khoản ký quỹ NEXUS Escrow.</span>
            </div>

            {/* Action Buttons using shadcn Button */}
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
              {(queryParams.orderId || queryParams.orderNumber) ? (
                <Button
                  variant="default"
                  size="lg"
                  onClick={() => navigate(`/orders/${queryParams.orderId || queryParams.orderNumber}`)}
                  className="w-full sm:w-auto px-6 h-12 bg-on-surface text-surface hover:bg-black font-bold text-sm tracking-wide shadow-sm"
                >
                  <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                  <span>Xem chi tiết đơn hàng</span>
                </Button>
              ) : (
                <Button
                  variant="default"
                  size="lg"
                  onClick={() => navigate('/orders')}
                  className="w-full sm:w-auto px-6 h-12 bg-on-surface text-surface hover:bg-black font-bold text-sm tracking-wide shadow-sm"
                >
                  <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                  <span>Xem đơn hàng của tôi</span>
                </Button>
              )}

              {isSuccess && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => navigate('/orders')}
                  className="w-full sm:w-auto px-6 h-12 font-bold text-sm tracking-wide border-line text-on-surface hover:bg-surface-container"
                >
                  <span className="material-symbols-outlined text-[20px]">inventory_2</span>
                  <span>Lịch sử đơn hàng</span>
                </Button>
              )}

              {!isSuccess && (
                <Button
                  variant="brand"
                  size="lg"
                  onClick={() => navigate('/checkout')}
                  className="w-full sm:w-auto px-6 h-12 font-bold text-sm tracking-wide shadow-sm"
                >
                  <span className="material-symbols-outlined text-[20px]">refresh</span>
                  <span>Thử thanh toán lại</span>
                </Button>
              )}

              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate('/')}
                className="w-full sm:w-auto px-6 h-12 font-bold text-sm tracking-wide border-line text-on-surface hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[20px]">home</span>
                <span>Trang chủ</span>
              </Button>
            </div>
          </Card>
        )}
      </main>

      <CatalogFooter />
    </div>
  );
};

export default PaymentResultPage;

