import { useState, useEffect, useCallback } from 'react';
import AdminHeader from '../../components/layout/AdminHeader';
import AdminFooter from '../../components/layout/AdminFooter';
import {
  Button,
  Badge,
  Card,
  CardContent,
  Input,
  Textarea,
  Label,
  Select,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui';
import {
  adminListStoreRegistrations,
  adminGetStoreRegistrationDetail,
  adminApproveStoreRegistration,
  adminRejectStoreRegistration,
} from '../../api/storeRegistration';
import { isInvalidLocalMediaUrl } from '../../api/media';
import { useNotifications } from '../../context/NotificationContext';

const STORE_ROWS_PER_PAGE_OPTIONS = [
  { value: '10', label: '10' },
  { value: '25', label: '25' },
  { value: '50', label: '50' },
];

function KycDocumentThumb({ docKey, url, label, spanFull = false }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!url) return null;

  if (isInvalidLocalMediaUrl(url) || imgFailed) {
    return (
      <div
        data-testid={`invalid-kyc-doc-${docKey}`}
        className={`rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-center space-y-1 ${
          spanFull ? 'col-span-2' : ''
        }`}
      >
        <span
          aria-hidden="true"
          className="material-symbols-outlined text-[20px] text-amber-600"
        >
          broken_image
        </span>
        <div className="text-[11px] font-bold text-amber-900">
          {label} không hợp lệ
        </div>
        <div className="text-[10px] text-amber-800 leading-snug">
          URL cục bộ/tạm thời không thể tải. Vui lòng từ chối để người bán tải lại ảnh.
        </div>
      </div>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`group relative block rounded-xl overflow-hidden border border-neutral-200 bg-white hover:border-[#E46E2E] shadow-2xs transition-all ${
        spanFull ? 'col-span-2' : ''
      }`}
    >
      <img
        src={url}
        alt={label}
        onError={() => setImgFailed(true)}
        className={`w-full ${spanFull ? 'h-28' : 'h-24'} object-cover group-hover:scale-105 transition-transform`}
        loading="lazy"
        decoding="async"
      />
      <div className="p-1 bg-neutral-900/80 text-[10px] text-white text-center font-medium truncate">
        {label} ↗
      </div>
    </a>
  );
}

export default function AdminStoreApprovalsPage() {
  const { addNotification } = useNotifications();
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [activeTab, setActiveTab] = useState('ALL'); // ALL, PENDING_REVIEW, APPROVED, REJECTED
  const [searchTerm, setSearchTerm] = useState('');
  const [counts, setCounts] = useState({ pendingCount: 0, approvedCount: 0, rejectedCount: 0, totalItems: 0 });

  // Drawer & Modal States
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [actionItem, setActionItem] = useState(null); // Item to approve or reject
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [feedbackToast, setFeedbackToast] = useState('');

  // Fetch registrations
  const fetchList = useCallback(() => {
    setLoading(true);
    const statusParam = activeTab === 'ALL' ? '' : activeTab;
    adminListStoreRegistrations({ page: 1, limit: 50, keyword: searchTerm, status: statusParam })
      .then((res) => {
        if (res && res.items) {
          setRegistrations(res.items);
          setCounts({
            pendingCount: res.pendingCount ?? res.pending_count ?? 0,
            approvedCount: res.approvedCount ?? res.approved_count ?? 0,
            rejectedCount: res.rejectedCount ?? res.rejected_count ?? 0,
            totalItems: res.totalItems ?? res.total_items ?? res.items.length,
          });
        }
      })
      .catch((err) => {
        console.warn('Failed to load store registrations:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [activeTab, searchTerm]);

  useEffect(() => {
    let isMounted = true;
    const statusParam = activeTab === 'ALL' ? '' : activeTab;
    adminListStoreRegistrations({ page: 1, limit: 50, keyword: searchTerm, status: statusParam })
      .then((res) => {
        if (!isMounted) return;
        if (res && res.items) {
          setRegistrations(res.items);
          setCounts({
            pendingCount: res.pendingCount ?? res.pending_count ?? 0,
            approvedCount: res.approvedCount ?? res.approved_count ?? 0,
            rejectedCount: res.rejectedCount ?? res.rejected_count ?? 0,
            totalItems: res.totalItems ?? res.total_items ?? res.items.length,
          });
        }
      })
      .catch((err) => {
        console.warn('Failed to load store registrations:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeTab, searchTerm]);

  // Handle Search submit
  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    fetchList();
  };

  // Open Drawer Detail
  const handleOpenDetail = async (item) => {
    try {
      const full = await adminGetStoreRegistrationDetail(item.id);
      setSelectedDetail(full || item);
    } catch {
      setSelectedDetail(item);
    }
    setIsDetailOpen(true);
  };

  // Trigger Approve
  const handlePromptApprove = (item, e) => {
    if (e) e.stopPropagation();
    setActionItem(item);
    setActionError('');
    setIsApproveModalOpen(true);
  };

  const handleConfirmApprove = async () => {
    if (!actionItem) return;
    setActionLoading(true);
    setActionError('');
    try {
      await adminApproveStoreRegistration(actionItem.id);
      setIsApproveModalOpen(false);
      if (isDetailOpen && selectedDetail?.id === actionItem.id) {
        setSelectedDetail((prev) => ({ ...prev, status: 'APPROVED' }));
      }
      setFeedbackToast(`Đã phê duyệt thành công gian hàng "${actionItem.storeName}". Tài khoản đã được nâng cấp lên SELLER.`);
      addNotification?.({
        type: 'STORE_APPROVED',
        category: 'SYSTEM',
        title: `Đã phê duyệt mở gian hàng: ${actionItem.storeName}`,
        content: `Hồ sơ mở gian hàng "${actionItem.storeName}" đã được phê duyệt. Tài khoản của người dùng đã được nâng cấp lên vai trò SELLER.`,
        targetUrl: '/admin/store-approvals',
        targetLabel: 'Xem danh sách xét duyệt →',
      });
      setTimeout(() => setFeedbackToast(''), 4000);
      fetchList();
    } catch (err) {
      setActionError(err.message || 'Không thể phê duyệt hồ sơ.');
    } finally {
      setActionLoading(false);
    }
  };

  // Trigger Reject
  const handlePromptReject = (item, e) => {
    if (e) e.stopPropagation();
    setActionItem(item);
    setRejectionReason('');
    setActionError('');
    setIsRejectModalOpen(true);
  };

  const handleConfirmReject = async () => {
    if (!actionItem) return;
    if (!rejectionReason.trim()) {
      setActionError('Vui lòng nhập lý do từ chối hồ sơ');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      await adminRejectStoreRegistration(actionItem.id, rejectionReason.trim());
      setIsRejectModalOpen(false);
      if (isDetailOpen && selectedDetail?.id === actionItem.id) {
        setSelectedDetail((prev) => ({
          ...prev,
          status: 'REJECTED',
          rejectionReason: rejectionReason.trim(),
        }));
      }
      setFeedbackToast(`Đã từ chối đơn đăng ký "${actionItem.storeName}".`);
      addNotification?.({
        type: 'STORE_REJECTED',
        category: 'SYSTEM',
        title: `Đã từ chối hồ sơ gian hàng: ${actionItem.storeName}`,
        content: `Hồ sơ "${actionItem.storeName}" đã bị từ chối với lý do: "${rejectionReason.trim()}".`,
        targetUrl: '/admin/store-approvals',
        targetLabel: 'Xem danh sách xét duyệt →',
      });
      setTimeout(() => setFeedbackToast(''), 4000);
      fetchList();
    } catch (err) {
      setActionError(err.message || 'Không thể từ chối hồ sơ.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#F8F9FA] flex flex-col font-sans text-neutral-800"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
    >
      <AdminHeader activeNav="store-approvals" />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Toast Feedback */}
        {feedbackToast && (
          <div
            role="status"
            aria-live="polite"
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between shadow-xs animate-fadeIn"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-emerald-600" aria-hidden="true">check_circle</span>
              <span>{feedbackToast}</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setFeedbackToast('')}
              aria-label="Đóng thông báo"
              className="h-6 w-6 text-emerald-600 hover:text-emerald-900"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </Button>
          </div>
        )}

        {/* Page Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-neutral-900 tracking-tight">
              Quản lý Xét duyệt Mở Gian Hàng
            </h1>
            <p className="text-xs text-neutral-500 mt-1">
              Thẩm định hồ sơ định danh (KYC) từ Người mua muốn đăng ký kinh doanh trên sàn NEXUS.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchList}
            className="self-start sm:self-auto rounded-xl gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>Làm mới danh sách</span>
          </Button>
        </div>

        {/* Metric Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-white border-neutral-200 shadow-2xs">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Chờ xét duyệt</span>
                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">hourglass_top</span>
                </span>
              </div>
              <div className="text-2xl font-black text-amber-600">{counts.pendingCount}</div>
              <p className="text-[11px] text-neutral-400 mt-1">Cần quản trị viên thẩm định mở quyền Người bán</p>
            </CardContent>
          </Card>

          <Card className="bg-white border-neutral-200 shadow-2xs">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Đã phê duyệt</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">check_circle</span>
                </span>
              </div>
              <div className="text-2xl font-black text-emerald-600">{counts.approvedCount}</div>
              <p className="text-[11px] text-neutral-400 mt-1">Đã kích hoạt gian hàng và Kênh Người Bán</p>
            </CardContent>
          </Card>

          <Card className="bg-white border-neutral-200 shadow-2xs">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Đã từ chối</span>
                <span className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">cancel</span>
                </span>
              </div>
              <div className="text-2xl font-black text-rose-600">{counts.rejectedCount}</div>
              <p className="text-[11px] text-neutral-400 mt-1">Không đạt chuẩn KYC / Đang đợi nộp lại</p>
            </CardContent>
          </Card>

          <Card className="bg-white border-neutral-200 shadow-2xs">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Tổng số đơn</span>
                <span className="w-8 h-8 rounded-lg bg-neutral-100 text-neutral-600 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">store</span>
                </span>
              </div>
              <div className="text-2xl font-black text-neutral-800">{counts.totalItems}</div>
              <p className="text-[11px] text-neutral-400 mt-1">Tất cả hồ sơ đăng ký trong hệ thống</p>
            </CardContent>
          </Card>
        </div>

        {/* Filter Bar & Search */}
        <Card className="bg-white border-neutral-200 shadow-2xs">
          <CardContent className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            {/* Status Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'PENDING_REVIEW', label: `Chờ duyệt (${counts.pendingCount})` },
                { id: 'APPROVED', label: `Đã duyệt (${counts.approvedCount})` },
                { id: 'REJECTED', label: `Từ chối (${counts.rejectedCount})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#E46E2E] text-white shadow-2xs'
                      : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Form */}
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-md w-full">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-3 top-2.5 text-neutral-400 text-[18px]">
                  search
                </span>
                <Input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm theo tên shop, người nộp, CCCD..."
                  className="h-9 pl-9 pr-3 text-xs rounded-xl border-neutral-200"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="px-3.5 h-9 bg-neutral-800 hover:bg-neutral-900 text-white rounded-xl text-xs font-semibold shadow-2xs transition-colors shrink-0"
              >
                Tìm
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Data Table */}
        <Card className="bg-white border-neutral-200 shadow-2xs">
          {loading ? (
            <div className="py-20 text-center text-neutral-400 text-xs">
              <div className="w-8 h-8 border-3 border-[#E46E2E]/20 border-t-[#E46E2E] rounded-full animate-spin mx-auto mb-2" />
              <span>Đang tải danh sách hồ sơ...</span>
            </div>
          ) : registrations.length === 0 ? (
            <div className="py-16 text-center text-neutral-500 text-xs space-y-2">
              <span className="material-symbols-outlined text-[36px] text-neutral-300">inbox</span>
              <p className="font-semibold text-neutral-700">Không có hồ sơ nào phù hợp</p>
              <p className="text-neutral-400">Các hồ sơ đăng ký mở gian hàng mới sẽ hiển thị tại đây.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F5] border-b border-neutral-200 text-neutral-500 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Gian hàng</th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Người đại diện</th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Loại hình &amp; CCCD</th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Khu vực kho</th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Trạng thái</th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">Ngày gửi</th>
                    <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
              {registrations
                .slice((Math.min(currentPage, Math.max(1, Math.ceil(registrations.length / rowsPerPage))) - 1) * rowsPerPage, Math.min(currentPage, Math.max(1, Math.ceil(registrations.length / rowsPerPage))) * rowsPerPage)
                .map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => handleOpenDetail(item)}
                      className="hover:bg-neutral-50/70 transition-colors cursor-pointer group"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-neutral-900 text-sm group-hover:text-[#E46E2E] transition-colors">
                          {item.storeName || item.store_name || 'Chưa đặt tên'}
                        </div>
                        <div className="text-neutral-500 text-[11px] truncate max-w-xs flex items-center gap-1 mt-0.5">
                          <span className="material-symbols-outlined text-[13px] text-neutral-400" aria-hidden="true">call</span>
                          <span>{item.phone || item.applicantPhone || item.applicant_phone || 'Chưa có SĐT'}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-neutral-800">
                          {item.applicantName || item.applicant_name || 'Người dùng'}
                        </div>
                        <div className="text-neutral-500 text-[11px] flex items-center gap-1 mt-0.5">
                          <span className="material-symbols-outlined text-[13px] text-neutral-400" aria-hidden="true">mail</span>
                          <span>{item.applicantEmail || item.applicant_email || item.email || 'Chưa cập nhật'}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Badge
                          variant={
                            (item.businessType || item.business_type) === 'ENTERPRISE'
                              ? 'default'
                              : (item.businessType || item.business_type) === 'HOUSEHOLD'
                                ? 'warm'
                                : 'success'
                          }
                          className="mb-1 text-[10px] whitespace-nowrap"
                        >
                          {(item.businessType || item.business_type) === 'ENTERPRISE'
                            ? 'Doanh nghiệp'
                            : (item.businessType || item.business_type) === 'HOUSEHOLD'
                              ? 'Hộ kinh doanh'
                              : 'Cá nhân'}
                        </Badge>
                        <div className="text-neutral-700 font-mono text-[11px] font-medium tracking-wide flex items-center gap-1">
                          <span className="text-neutral-400 text-[10px]">
                            {(item.businessType || item.business_type) === 'ENTERPRISE' ? 'MST:' : 'CCCD:'}
                          </span>
                          <span>{item.identificationNumber || item.identification_number || 'Chưa cung cấp'}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-neutral-800 font-medium whitespace-nowrap">{item.city || 'Chưa cập nhật'}</div>
                        {item.ward && <div className="text-neutral-400 text-[11px]">{item.ward}</div>}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {item.status === 'PENDING_REVIEW' ? (
                          <Badge variant="warning" className="gap-1.5 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" aria-hidden="true" />
                            <span>Chờ duyệt</span>
                          </Badge>
                        ) : item.status === 'APPROVED' ? (
                          <Badge variant="success" className="gap-1.5 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                            <span>Đã duyệt</span>
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="gap-1.5 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                            <span>Từ chối</span>
                          </Badge>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-neutral-500 text-[11px] whitespace-nowrap tabular-nums">
                        {(item.createdAt || item.created_at)
                          ? new Date(item.createdAt || item.created_at).toLocaleDateString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Chưa cập nhật'}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Xem chi tiết"
                            aria-label={`Xem chi tiết ${item.storeName || item.store_name || 'gian hàng'}`}
                            onClick={() => handleOpenDetail(item)}
                            className="h-8 w-8 text-neutral-500 hover:text-neutral-800 shrink-0"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">visibility</span>
                          </Button>

                          {item.status === 'PENDING_REVIEW' && (
                            <div className="flex flex-col gap-1.5 min-w-[84px]">
                              <Button
                                type="button"
                                variant="success"
                                size="xs"
                                title="Phê duyệt mở shop"
                                onClick={(e) => handlePromptApprove(item, e)}
                                className="w-full justify-center px-2.5 py-1 font-bold text-[11px] shadow-2xs gap-1 whitespace-nowrap"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">check</span>
                                <span>Duyệt</span>
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                title="Từ chối hồ sơ"
                                onClick={(e) => handlePromptReject(item, e)}
                                className="w-full justify-center px-2.5 py-1 font-bold text-[11px] shadow-2xs gap-1 whitespace-nowrap"
                              >
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">close</span>
                                <span>Từ chối</span>
                              </Button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!loading && registrations.length > 0 && (
              <div className="px-5 py-3.5 bg-[#FAF9F5] border-t border-neutral-100 rounded-b-xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-600">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span>
                    Hiển thị{' '}
                    <strong className="text-neutral-900">
                      {registrations.length === 0 ? 0 : (Math.min(currentPage, Math.max(1, Math.ceil(registrations.length / rowsPerPage))) - 1) * rowsPerPage + 1}
                      {' '}đến{' '}
                      {Math.min(Math.min(currentPage, Math.max(1, Math.ceil(registrations.length / rowsPerPage))) * rowsPerPage, registrations.length)}
                    </strong>{' '}
                    trong tổng số <strong className="text-neutral-900">{registrations.length}</strong> hồ sơ
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="store-rows-per-page">Số dòng:</label>
                    <div className="w-20">
                      <Select
                        id="store-rows-per-page"
                        ariaLabel="Số dòng mỗi trang"
                        size="sm"
                        searchable={false}
                        contentClassName="bottom-full mb-1.5 mt-0"
                        value={String(rowsPerPage)}
                        onValueChange={(val) => {
                          setRowsPerPage(Number(val));
                          setCurrentPage(1);
                        }}
                        options={STORE_ROWS_PER_PAGE_OPTIONS}
                      />
                    </div>
                  </div>
                </div>

                <nav aria-label="Phân trang hồ sơ duyệt cửa hàng" className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Trang trước"
                    className="h-7 px-2.5"
                  >
                    Trước
                  </Button>
                  {Array.from({ length: Math.max(1, Math.ceil(registrations.length / rowsPerPage)) }, (_, i) => i + 1).map((page) => {
                    const safePage = Math.min(currentPage, Math.max(1, Math.ceil(registrations.length / rowsPerPage)));
                    return (
                      <Button
                        key={page}
                        variant={page === safePage ? 'brand' : 'outline'}
                        size="xs"
                        onClick={() => setCurrentPage(page)}
                        aria-label={`Trang ${page}`}
                        aria-current={page === safePage ? 'page' : undefined}
                        className="w-7 h-7 p-0"
                      >
                        {page}
                      </Button>
                    );
                  })}
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={currentPage >= Math.max(1, Math.ceil(registrations.length / rowsPerPage))}
                    onClick={() => setCurrentPage((p) => Math.min(Math.max(1, Math.ceil(registrations.length / rowsPerPage)), p + 1))}
                    aria-label="Trang sau"
                    className="h-7 px-2.5"
                  >
                    Sau
                  </Button>
                </nav>
              </div>
          )}
        </Card>
      </main>

      {/* DETAIL DRAWER */}
      {isDetailOpen && selectedDetail && (
        <div
          className="fixed inset-0 z-50 overflow-hidden flex justify-end animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết hồ sơ thẩm định gian hàng"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-2xs transition-opacity cursor-pointer"
            onClick={() => setIsDetailOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-lg bg-white shadow-2xl z-10 flex flex-col h-full overflow-y-auto">
            {/* Drawer Header */}
            <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-[#FAF9F5]">
              <div>
                <Badge variant="warm" className="mb-1 text-[10px] font-bold uppercase tracking-wider">
                  Hồ sơ Thẩm định Gian hàng (KYC)
                </Badge>
                <h3 className="text-lg font-bold text-neutral-900">{selectedDetail.storeName}</h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Đóng ngăn chi tiết"
                onClick={() => setIsDetailOpen(false)}
                className="w-8 h-8 rounded-full text-neutral-500 hover:bg-neutral-200"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
              </Button>
            </div>

            {/* Drawer Content */}
            <div className="p-6 space-y-6 flex-1 text-xs">
              {/* Status Banner */}
              <div
                className={`p-4 rounded-xl border flex items-center justify-between ${
                  selectedDetail.status === 'PENDING_REVIEW'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : selectedDetail.status === 'APPROVED'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div>
                  <span className="font-bold text-sm block">
                    {selectedDetail.status === 'PENDING_REVIEW'
                      ? 'Đang chờ phê duyệt'
                      : selectedDetail.status === 'APPROVED'
                        ? 'Đã được phê duyệt'
                        : 'Hồ sơ đã bị từ chối'}
                  </span>
                  {selectedDetail.rejectionReason && (
                    <p className="text-[11px] mt-1 font-medium">Lý do: {selectedDetail.rejectionReason}</p>
                  )}
                </div>
                <span className="material-symbols-outlined text-[28px]">
                  {selectedDetail.status === 'PENDING_REVIEW'
                    ? 'hourglass_top'
                    : selectedDetail.status === 'APPROVED'
                      ? 'verified'
                      : 'cancel'}
                </span>
              </div>

              {/* Identity & Legal Info */}
              <Card className="bg-neutral-50 p-4 rounded-xl border border-neutral-100 space-y-2.5">
                <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[10px]">
                  Thông tin định danh & Pháp lý
                </h4>
                <div className="flex justify-between py-1 border-b border-neutral-200/50">
                  <span className="text-neutral-500">Chủ tài khoản:</span>
                  <span className="font-semibold text-neutral-800">{selectedDetail.applicantName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/50">
                  <span className="text-neutral-500">Email:</span>
                  <span className="font-semibold text-neutral-800">{selectedDetail.email || selectedDetail.applicantEmail}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/50">
                  <span className="text-neutral-500">Hotline:</span>
                  <span className="font-semibold text-neutral-800">{selectedDetail.phone}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/50">
                  <span className="text-neutral-500">Loại hình kinh doanh:</span>
                  <Badge variant="warm" className="font-bold text-[#E46E2E]">
                    {(selectedDetail.businessType || selectedDetail.business_type) === 'ENTERPRISE'
                      ? 'Doanh nghiệp'
                      : (selectedDetail.businessType || selectedDetail.business_type) === 'HOUSEHOLD'
                        ? 'Hộ kinh doanh'
                        : 'Cá nhân'}
                  </Badge>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-neutral-500">
                    {(selectedDetail.businessType || selectedDetail.business_type) === 'ENTERPRISE'
                      ? 'Mã số thuế doanh nghiệp:'
                      : 'Số CCCD người đại diện:'}
                  </span>
                  <span className="font-mono font-bold text-neutral-900">
                    {selectedDetail.identificationNumber || selectedDetail.identification_number || 'Chưa cung cấp'}
                  </span>
                </div>

                {/* Uploaded KYC Documents Preview */}
                {(selectedDetail.cccdFrontUrl ||
                  selectedDetail.cccd_front_url ||
                  selectedDetail.cccdBackUrl ||
                  selectedDetail.cccd_back_url ||
                  selectedDetail.taxDocumentUrl ||
                  selectedDetail.tax_document_url ||
                  selectedDetail.businessLicenseUrl ||
                  selectedDetail.business_license_url) && (
                  <div className="pt-2.5 border-t border-neutral-200/60 space-y-2">
                    <span className="text-[10px] font-bold text-neutral-600 block uppercase tracking-wider">
                      Ảnh chụp giấy tờ định danh &amp; pháp lý đã nộp:
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <KycDocumentThumb
                        docKey="cccdFront"
                        url={selectedDetail.cccdFrontUrl || selectedDetail.cccd_front_url}
                        label="Mặt trước CCCD"
                      />
                      <KycDocumentThumb
                        docKey="cccdBack"
                        url={selectedDetail.cccdBackUrl || selectedDetail.cccd_back_url}
                        label="Mặt sau CCCD"
                      />
                      <KycDocumentThumb
                        docKey="taxDoc"
                        url={
                          selectedDetail.taxDocumentUrl ||
                          selectedDetail.tax_document_url ||
                          selectedDetail.businessLicenseUrl ||
                          selectedDetail.business_license_url
                        }
                        label="Giấy phép ĐKKD / Mã số thuế"
                        spanFull
                      />
                    </div>
                  </div>
                )}
              </Card>

              {/* Payout Bank Info */}
              {(selectedDetail.bankName ||
                selectedDetail.bank_name ||
                selectedDetail.bankAccountNumber ||
                selectedDetail.bank_account_number ||
                selectedDetail.bankAccountHolder ||
                selectedDetail.bank_account_holder) && (
                <Card className="bg-neutral-50 p-4 rounded-xl border border-neutral-100 space-y-2.5">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[10px]">
                    Tài khoản ngân hàng thụ hưởng (Giải ngân)
                  </h4>
                  <div className="flex justify-between py-1 border-b border-neutral-200/50">
                    <span className="text-neutral-500">Ngân hàng:</span>
                    <span className="font-semibold text-neutral-800">
                      {selectedDetail.bankName || selectedDetail.bank_name || 'Chưa cung cấp'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-neutral-200/50">
                    <span className="text-neutral-500">Số tài khoản:</span>
                    <span className="font-mono font-bold tabular-nums text-neutral-900">
                      {selectedDetail.bankAccountNumber || selectedDetail.bank_account_number || 'Chưa cung cấp'}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-neutral-500">Chủ tài khoản:</span>
                    <span className="font-bold text-neutral-800 uppercase">
                      {selectedDetail.bankAccountHolder || selectedDetail.bank_account_holder || 'Chưa cung cấp'}
                    </span>
                  </div>
                </Card>
              )}

              {/* Warehouse & Logistics */}
              <Card className="bg-neutral-50 p-4 rounded-xl border border-neutral-100 space-y-2.5">
                <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[10px]">
                  Địa chỉ kho lấy hàng
                </h4>
                <div className="flex justify-between py-1 border-b border-neutral-200/50">
                  <span className="text-neutral-500">Tỉnh / Thành phố:</span>
                  <span className="font-semibold text-neutral-800">{selectedDetail.city}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-neutral-200/50">
                  <span className="text-neutral-500">Phường / Xã:</span>
                  <span className="font-semibold text-neutral-800">{selectedDetail.ward || 'Chưa cung cấp'}</span>
                </div>
                <div className="py-1">
                  <span className="text-neutral-500 block mb-1">Địa chỉ chi tiết:</span>
                  <p className="font-medium text-neutral-800 bg-white p-2.5 rounded-lg border border-neutral-200">
                    {selectedDetail.pickupAddress}
                  </p>
                </div>
              </Card>

              {/* Bio / Description */}
              {selectedDetail.description && (
                <Card className="bg-neutral-50 p-4 rounded-xl border border-neutral-100 space-y-1.5">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[10px]">
                    Giới thiệu gian hàng
                  </h4>
                  <p className="text-neutral-700 leading-relaxed bg-white p-2.5 rounded-lg border border-neutral-200">
                    {selectedDetail.description}
                  </p>
                </Card>
              )}
            </div>

            {/* Drawer Actions */}
            {selectedDetail.status === 'PENDING_REVIEW' && (
              <div className="p-4 border-t border-neutral-100 bg-[#FAF9F5] flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handlePromptReject(selectedDetail)}
                  className="border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl font-bold text-xs"
                >
                  Từ chối hồ sơ
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  onClick={() => handlePromptApprove(selectedDetail)}
                  className="rounded-xl font-bold text-xs gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>Phê duyệt ngay</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* APPROVE CONFIRM DIALOG */}
      <Dialog open={isApproveModalOpen} onOpenChange={setIsApproveModalOpen}>
        {actionItem && (
          <DialogContent
            size="sm"
            className="rounded-3xl p-6 space-y-5 bg-white border-neutral-100 shadow-2xl"
            onClose={() => setIsApproveModalOpen(false)}
          >
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">verified</span>
            </div>
            <DialogHeader className="p-0 border-0 space-y-1.5">
              <DialogTitle className="text-base font-bold text-neutral-900">
                Xác nhận phê duyệt gian hàng?
              </DialogTitle>
              <DialogDescription className="text-xs text-neutral-500 leading-relaxed">
                Sau khi phê duyệt, tài khoản <strong className="text-neutral-800">{actionItem.applicantName}</strong> sẽ chính thức được nâng quyền thành <strong className="text-[#E46E2E]">SELLER</strong> và kích hoạt tên shop <strong className="text-neutral-800">{actionItem.storeName}</strong>.
              </DialogDescription>
            </DialogHeader>

            {actionError && (
              <div className="bg-rose-50 text-rose-700 text-xs p-3 rounded-xl border border-rose-200">
                {actionError}
              </div>
            )}

            <DialogFooter className="p-0 pt-2 border-t border-neutral-100 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsApproveModalOpen(false)}
                className="text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl"
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={actionLoading}
                onClick={handleConfirmApprove}
                className="px-5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl gap-1.5"
              >
                {actionLoading ? 'Đang duyệt...' : 'Xác nhận duyệt'}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* REJECT DIALOG */}
      <Dialog open={isRejectModalOpen} onOpenChange={setIsRejectModalOpen}>
        {actionItem && (
          <DialogContent
            size="sm"
            className="rounded-3xl p-6 space-y-4 bg-white border-neutral-100 shadow-2xl"
            onClose={() => setIsRejectModalOpen(false)}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">cancel</span>
            </div>
            <DialogHeader className="p-0 border-0 space-y-1">
              <DialogTitle className="text-base font-bold text-neutral-900">
                Từ chối hồ sơ mở gian hàng
              </DialogTitle>
              <DialogDescription className="text-xs text-neutral-500">
                Vui lòng cung cấp lý do từ chối để thông báo cho <strong className="text-neutral-800">{actionItem.applicantName}</strong> biết và bổ sung lại.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="reject-reason" className="text-xs font-bold text-neutral-700">
                Lý do từ chối <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="reject-reason"
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="VD: Số CCCD không rõ nét, địa chỉ kho chưa đủ số nhà hoặc tên gian hàng vi phạm bản quyền..."
                className="text-xs rounded-xl border-neutral-200 focus:ring-rose-500"
              />
            </div>

            {actionError && (
              <div className="bg-rose-50 text-rose-700 text-xs p-3 rounded-xl border border-rose-200">
                {actionError}
              </div>
            )}

            <DialogFooter className="p-0 pt-2 border-t border-neutral-100 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsRejectModalOpen(false)}
                className="text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl"
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={actionLoading}
                onClick={handleConfirmReject}
                className="px-5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl gap-1.5"
              >
                {actionLoading ? 'Đang gửi...' : 'Xác nhận từ chối'}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      <AdminFooter />
    </div>
  );
}
