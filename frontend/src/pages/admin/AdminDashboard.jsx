import { useState, useEffect, useMemo } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Gavel,
  Search,
  Bell,
  DollarSign,
  Menu,
  X,
  ChevronRight,
  MoreHorizontal,
  ArrowUpRight,
} from "lucide-react";
import { request } from "../../api/client";
import { formatVND } from "../../utils/currency";
import "./styles.css";

const navigation = [
  { id: "Overview", label: "Tổng quan", icon: LayoutDashboard },
  { id: "Products", label: "Sản phẩm", icon: Package },
  { id: "Orders", label: "Đơn hàng", icon: ShoppingCart },
  { id: "Auctions", label: "Đấu giá", icon: Gavel },
  { id: "Users", label: "Người dùng", icon: Users },
];

const STATUS_LABELS = {
  COMPLETED: "Hoàn tất",
  PROCESSING: "Đang xử lý",
  PENDING: "Chờ xử lý",
  ESCROW_HELD: "Đang giữ ký quỹ",
  CANCELLED: "Đã hủy",
};

export default function AdminDashboard() {
  const [activePage, setActivePage] = useState("Overview");
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    let isMounted = true;
    request("/admin/orders?limit=10")
      .then((res) => {
        if (!isMounted) return;
        const rawList = Array.isArray(res) ? res : res?.items || res?.content || [];
        const normalized = rawList.map((o) => {
          const rawStatus = String(o.status || "PENDING").toUpperCase();
          return {
            id: o.orderCode || o.id || "ORD-0000",
            customer: o.buyerName || o.buyer?.name || "Khách hàng",
            product: o.productName || o.items?.[0]?.productName || "Đơn hàng NEXUS",
            amountValue: Number(o.totalAmount ?? o.amount ?? 0),
            amount: formatVND(Number(o.totalAmount ?? o.amount ?? 0)),
            rawStatus,
            status: STATUS_LABELS[rawStatus] || o.status || "Chờ xử lý",
          };
        });
        setOrders(normalized);
      })
      .catch(() => {
        if (isMounted) setOrders([]);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const summary = useMemo(() => {
    const totalRevenue = orders.reduce((acc, o) => acc + (o.amountValue || 0), 0);
    const completed = orders.filter((o) => o.rawStatus === "COMPLETED").length;
    const processing = orders.filter((o) => o.rawStatus === "PROCESSING" || o.rawStatus === "ESCROW_HELD").length;
    const pending = orders.filter((o) => o.rawStatus === "PENDING").length;
    const cancelled = orders.filter((o) => o.rawStatus === "CANCELLED").length;
    return {
      totalRevenue,
      totalOrders: orders.length,
      completed,
      processing,
      pending,
      cancelled,
    };
  }, [orders]);

  const stats = [
    {
      title: "Tổng doanh thu",
      value: formatVND(summary.totalRevenue),
      change: "0%",
      icon: DollarSign,
    },
    {
      title: "Tổng đơn hàng",
      value: summary.totalOrders.toLocaleString("vi-VN"),
      change: "0%",
      icon: ShoppingCart,
    },
    {
      title: "Khách hàng hoạt động",
      value: "0",
      change: "0%",
      icon: Users,
    },
    {
      title: "Phiên đấu giá trực tiếp",
      value: "0",
      change: "0%",
      icon: Gavel,
    },
  ];

  const filteredOrders = orders.filter((order) =>
    `${order.id} ${order.customer} ${order.product} ${order.status}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const activeNavItem = navigation.find((item) => item.id === activePage) || navigation[0];

  return (
    <div className="dashboard">
      {sidebarOpen && (
        <button
          className="mobile-overlay"
          aria-label="Đóng thanh bên"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">N</div>
          <div>
            <h2>NEXUS</h2>
            <span>QUẢN TRỊ THƯƠNG MẠI</span>
          </div>
          <button
            className="close-sidebar"
            onClick={() => setSidebarOpen(false)}
            aria-label="Đóng thanh bên"
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace">
          <div className="workspace-icon">N</div>
          <div>
            <strong>Sàn NEXUS</strong>
            <span>Gói Doanh nghiệp</span>
          </div>
        </div>

        <p className="nav-heading">DANH MỤC CHÍNH</p>

        <nav className="navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-link ${activePage === id ? "active" : ""}`}
              onClick={() => {
                setActivePage(id);
                setSidebarOpen(false);
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
              {id === "Orders" && summary.totalOrders > 0 && (
                <span className="nav-badge">{summary.totalOrders}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="security-card">
            <div className="security-icon">✓</div>
            <strong>Hệ thống được bảo vệ</strong>
            <p>Các kiểm tra bảo mật đều đã cập nhật.</p>
            <button onClick={() => setActivePage("Overview")}>
              Xem bảo mật <ChevronRight size={15} />
            </button>
          </div>

          <div className="admin-profile">
            <div className="avatar">QT</div>
            <div>
              <strong>Quản trị viên</strong>
              <span>Quản trị tối cao</span>
            </div>
            <MoreHorizontal size={20} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="page-heading">
            <button
              className="menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở trình đơn"
            >
              <Menu size={22} />
            </button>
            <div>
              <div className="breadcrumb">
                Không gian làm việc <ChevronRight size={13} /> {activeNavItem.label}
              </div>
              <h1>{activeNavItem.label}</h1>
              <p>Quản lý toàn diện hoạt động sàn giao dịch của bạn.</p>
            </div>
          </div>

          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm kiếm đơn hàng..."
              />
            </label>
            <button className="notification-button" aria-label="Thông báo">
              <Bell size={19} />
              <span />
            </button>
            <div className="topbar-avatar">QT</div>
          </div>
        </header>

        <div className="content">
          {activePage === "Overview" ? (
            <>
              <section className="welcome">
                <div>
                  <h2>Chào mừng trở lại, Quản trị viên ✨</h2>
                  <p>Tổng hợp tình hình vận hành sàn giao dịch hôm nay.</p>
                </div>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Products")}
                >
                  + Thêm sản phẩm
                </button>
              </section>

              <section className="stats-grid">
                {stats.map(({ title, value, change, icon: Icon }) => (
                  <article className="stat-card" key={title}>
                    <div className="stat-top">
                      <span>{title}</span>
                      <div className="stat-icon">
                        <Icon size={20} />
                      </div>
                    </div>
                    <h3>{value}</h3>
                    <div className="stat-footer">
                      <span className="positive">
                        <ArrowUpRight size={15} /> {change}
                      </span>
                      <span>so với tháng trước</span>
                    </div>
                  </article>
                ))}
              </section>

              <section className="middle-grid">
                <article className="panel revenue-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Tổng quan doanh thu</h3>
                      <p>Hiệu suất doanh số theo tuần</p>
                    </div>
                    <select defaultValue="week">
                      <option value="week">Tuần này</option>
                      <option value="month">Tháng này</option>
                    </select>
                  </div>

                  <div className="revenue-total">
                    <strong>{formatVND(summary.totalRevenue)}</strong>
                    <span>0%</span>
                  </div>

                  <div className="chart">
                    {[0, 0, 0, 0, 0, 0, 0].map((height, index) => (
                      <div className="chart-column" key={index}>
                        <div
                          className={`chart-bar ${index === 5 ? "highlight" : ""}`}
                          style={{ height: `${height}%` }}
                        />
                        <span>
                          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"][index]}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="panel summary-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Tóm tắt đơn hàng</h3>
                      <p>Phân bổ trạng thái đơn trong tháng</p>
                    </div>
                    <MoreHorizontal size={20} />
                  </div>

                  <div className="summary-total">{summary.totalOrders.toLocaleString("vi-VN")}</div>
                  <p className="summary-caption">Tổng đơn hàng trong tháng</p>

                  <div className="progress-track">
                    <div className="progress-completed" />
                    <div className="progress-processing" />
                    <div className="progress-pending" />
                  </div>

                  <div className="legend-row">
                    <span><i className="dot purple" /> Hoàn tất</span>
                    <strong>{summary.completed}</strong>
                  </div>
                  <div className="legend-row">
                    <span><i className="dot blue" /> Đang xử lý</span>
                    <strong>{summary.processing}</strong>
                  </div>
                  <div className="legend-row">
                    <span><i className="dot orange" /> Chờ xử lý</span>
                    <strong>{summary.pending}</strong>
                  </div>
                  <div className="legend-row">
                    <span><i className="dot gray" /> Đã hủy</span>
                    <strong>{summary.cancelled}</strong>
                  </div>
                </article>
              </section>

              <section className="panel orders-panel">
                <div className="panel-heading orders-heading">
                  <div>
                    <h3>Đơn hàng gần đây</h3>
                    <p>Các giao dịch mới nhất trên sàn thương mại</p>
                  </div>
                  <button
                    className="secondary-button"
                    onClick={() => setActivePage("Orders")}
                  >
                    Xem tất cả đơn hàng <ChevronRight size={15} />
                  </button>
                </div>

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>MÃ ĐƠN HÀNG</th>
                        <th>KHÁCH HÀNG</th>
                        <th>SẢN PHẨM</th>
                        <th>SỐ TIỀN</th>
                        <th>TRẠNG THÁI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((order) => (
                        <tr key={order.id}>
                          <td className="order-id">{order.id}</td>
                          <td>{order.customer}</td>
                          <td>{order.product}</td>
                          <td className="amount">{order.amount}</td>
                          <td>
                            <span
                              className={`status status-${order.rawStatus
                                .toLowerCase()
                                .replaceAll("_", "-")}`}
                            >
                              {order.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredOrders.length === 0 && (
                    <p className="empty-state">Chưa có đơn hàng nào phù hợp.</p>
                  )}
                </div>
              </section>
            </>
          ) : (
            <section className="panel placeholder">
              <div className="placeholder-icon">
                {activePage === "Products" ? (
                  <Package size={27} />
                ) : activePage === "Orders" ? (
                  <ShoppingCart size={27} />
                ) : activePage === "Auctions" ? (
                  <Gavel size={27} />
                ) : (
                  <Users size={27} />
                )}
              </div>
              <h2>{activeNavItem.label}</h2>
              <p>
                Phân hệ {activeNavItem.label.toLowerCase()} đã sẵn sàng kết nối trực tiếp với hệ thống máy chủ NEXUS.
              </p>
              <button
                className="primary-button"
                onClick={() => setActivePage("Overview")}
              >
                Quay lại tổng quan
              </button>
            </section>
          )}

          <footer className="footer">
            <span>© 2026 NEXUS Commerce</span>
            <span><i /> Toàn bộ hệ thống hoạt động ổn định</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
