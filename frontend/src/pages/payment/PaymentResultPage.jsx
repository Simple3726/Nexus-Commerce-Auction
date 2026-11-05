import { useEffect, useState, useMemo } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { formatVND } from '../../utils/currency';
import { navigate } from '../../utils/navigation';
import { getLatestPaymentByOrderId, isPaymentSuccess } from '../../api/payments';
import { clearCart } from '../../utils/cart';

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

export const PaymentResultPage = () => {
  const [paymentData, setPaymentData] = useState(null);
  const [loading, setLoading] = useState(true);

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

  useEffect(() => {
    let active = true;

    async function loadServerPayment() {
      if (!queryParams.orderId) {
        setLoading(false);
        return;
      }

      // If valid UUID format, query commerce-service for latest verified status
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryParams.orderId);
      if (isUuid) {
        try {
          const detail = await getLatestPaymentByOrderId(queryParams.orderId);
          if (active && detail) {
            setPaymentData(detail);
          }
        } catch (err) {
          console.warn('Unable to fetch latest payment from server:', err);
        }
      }
      if (active) setLoading(false);
    }

    loadServerPayment();
    return () => {
      active = false;
    };
  }, [queryParams.orderId]);

  const isSuccess = useMemo(() => {
    if (paymentData) {
      return isPaymentSuccess(paymentData);
    }
    return queryParams.success === true || queryParams.code === '00';
  }, [paymentData, queryParams]);

  // Clear cart upon successful payment
  useEffect(() => {
    if (isSuccess) {
      clearCart();
    }
  }, [isSuccess]);

  const displayOrderRef =
    (queryParams.orderNumber && !queryParams.orderNumber.startsWith('#') ? `#${queryParams.orderNumber}` : queryParams.orderNumber) ||
    (paymentData?.orderId ? `#ORD-${paymentData.orderId.slice(0, 8)}` : '') ||
    (queryParams.orderId ? `#ORD-${queryParams.orderId.slice(0, 8)}` : '') ||
    (queryParams.providerRef ? `#${queryParams.providerRef.replace(/_\d+$/, '')}` : '') ||
    '#NEXUS-ORDER';

  const displayAmount = Number(queryParams.amount) || Number(paymentData?.amount) || 0;
  const displayCode = queryParams.code || paymentData?.failureCode || (isSuccess ? '00' : '99');
  const displayMessage = VNPAY_CODE_MESSAGES[displayCode] || (isSuccess ? 'Giao dịch thanh toán thành công.' : 'Giao dịch thanh toán không thành công.');
  const displayProviderRef = queryParams.providerRef || paymentData?.providerRef || 'N/A';
  const displayStatus = paymentData?.status || queryParams.status || (isSuccess ? 'SUCCEEDED' : 'FAILED');

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans text-[#222222] antialiased selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      <CatalogHeader cartCount={0} />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {loading ? (
          <div className="bg-white rounded-3xl border border-[#E5E5E0] p-12 shadow-sm text-center animate-pulse">
            <div className="w-16 h-16 rounded-full bg-neutral-200 mx-auto mb-4" />
            <div className="h-6 bg-neutral-200 rounded w-1/2 mx-auto mb-3" />
            <div className="h-4 bg-neutral-100 rounded w-1/3 mx-auto" />
          </div>
        ) : (
          /* Hero Card */
          <div className="bg-white rounded-3xl border border-[#E5E5E0] p-6 sm:p-10 shadow-sm text-center">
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
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222]">
            {isSuccess ? 'Thanh toán thành công qua VNPAY' : 'Thanh toán không thành công'}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#71717A] max-w-lg mx-auto">
            {displayMessage}
          </p>

          {/* Status Pill */}
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide border shadow-2xs">
            <span
              className={`w-2 h-2 rounded-full ${
                isSuccess ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
            <span className={isSuccess ? 'text-emerald-700' : 'text-rose-700'}>
              {displayStatus} • Mã phản hồi: {displayCode}
            </span>
          </div>

          {/* Transaction Metadata Table */}
          <div className="mt-8 bg-[#FAF9F5] rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#71717A] mb-4">
              Chi tiết giao dịch VNPAY
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="pb-3 sm:pb-0 border-b sm:border-b-0 border-[#E5E5E0]">
                <span className="text-xs text-[#71717A] block">Mã đơn hàng</span>
                <span className="font-mono font-bold text-[#222222] text-base">{displayOrderRef}</span>
              </div>

              <div className="pb-3 sm:pb-0 border-b sm:border-b-0 border-[#E5E5E0]">
                <span className="text-xs text-[#71717A] block">Số tiền giao dịch</span>
                <span className="font-extrabold text-[#E46E2E] text-lg">{formatVND(displayAmount)}</span>
              </div>

              <div className="pt-2 border-t border-[#E5E5E0] sm:border-t-0">
                <span className="text-xs text-[#71717A] block">Cổng thanh toán</span>
                <span className="font-semibold text-[#222222] flex items-center gap-1.5 mt-0.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-blue-600"></span>
                  VNPAY Sandbox Gateway (v2.1.0)
                </span>
              </div>

              <div className="pt-2 border-t border-[#E5E5E0] sm:border-t-0">
                <span className="text-xs text-[#71717A] block">Mã tham chiếu GD (vnp_TxnRef)</span>
                <span className="font-mono text-xs font-semibold text-[#71717A] break-all">{displayProviderRef}</span>
              </div>
            </div>
          </div>

          {/* Escrow Guarantee Notice */}
          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#71717A]">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">verified_user</span>
            <span>Khoản tiền được bảo đảm an toàn qua tài khoản ký quỹ NEXUS Escrow.</span>
          </div>

          {/* Action Buttons */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            {queryParams.orderId && (
              <button
                type="button"
                onClick={() => navigate(`/orders/${queryParams.orderId}`)}
                className="w-full sm:w-auto px-6 h-12 rounded-xl bg-[#222222] hover:bg-black text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                <span>Xem chi tiết đơn hàng</span>
              </button>
            )}

            {!isSuccess && (
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="w-full sm:w-auto px-6 h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <span className="material-symbols-outlined text-[20px]">refresh</span>
                <span>Thử thanh toán lại</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full sm:w-auto px-6 h-12 rounded-xl border border-[#E5E5E0] hover:bg-neutral-100 text-[#222222] font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">home</span>
              <span>Trang chủ</span>
            </button>
          </div>
        </div>
        )}
      </main>

      <CatalogFooter />
    </div>
  );
};

export default PaymentResultPage;

