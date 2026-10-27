
import { useState } from "react";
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
import "./styles.css";

const stats = [
  {
    title: "Total Revenue",
    value: "$48,294",
    change: "+12.8%",
    icon: DollarSign,
  },
  {
    title: "Total Orders",
    value: "1,284",
    change: "+8.2%",
    icon: ShoppingCart,
  },
  {
    title: "Active Customers",
    value: "8,549",
    change: "+4.6%",
    icon: Users,
  },
  {
    title: "Live Auctions",
    value: "386",
    change: "+9.8%",
    icon: Gavel,
  },
];

const orders = [
  {
    id: "ORD-10482",
    customer: "Olivia Rhye",
    product: "Sony WH-1000XM5",
    amount: "$349.00",
    status: "Completed",
  },
  {
    id: "ORD-10481",
    customer: "Phoenix Baker",
    product: "Vintage Film Camera",
    amount: "$285.00",
    status: "Processing",
  },
  {
    id: "ORD-10480",
    customer: "Lana Steiner",
    product: "Minimal Desk Lamp",
    amount: "$89.00",
    status: "Pending",
  },
  {
    id: "ORD-10479",
    customer: "Demi Wilkinson",
    product: "Mechanical Keyboard",
    amount: "$159.00",
    status: "Completed",
  },
  {
    id: "ORD-10478",
    customer: "Candice Wu",
    product: "Leather Weekender",
    amount: "$220.00",
    status: "Escrow held",
  },
];

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Products", icon: Package },
  { label: "Orders", icon: ShoppingCart },
  { label: "Auctions", icon: Gavel },
  { label: "Users", icon: Users },
];

export default function AdminDashboard() {
  const [activePage, setActivePage] = useState("Overview");
  const [search, setSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const filteredOrders = orders.filter((order) =>
    `${order.id} ${order.customer} ${order.product} ${order.status}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="dashboard">
      {sidebarOpen && (
        <button
          className="mobile-overlay"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">N</div>
          <div>
            <h2>NEXUS</h2>
            <span>COMMERCE ADMIN</span>
          </div>
          <button
            className="close-sidebar"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <div className="workspace">
          <div className="workspace-icon">N</div>
          <div>
            <strong>Nexus Marketplace</strong>
            <span>Enterprise plan</span>
          </div>
        </div>

        <p className="nav-heading">MAIN MENU</p>

        <nav className="navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`nav-link ${activePage === label ? "active" : ""
                }`}
              onClick={() => {
                setActivePage(label);
                setSidebarOpen(false);
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
              {label === "Orders" && (
                <span className="nav-badge">8</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="security-card">
            <div className="security-icon">✓</div>
            <strong>Your store is protected</strong>
            <p>Security checks are up to date.</p>
            <button onClick={() => setActivePage("Settings")}>
              View security <ChevronRight size={15} />
            </button>
          </div>

          <div className="admin-profile">
            <div className="avatar">MY</div>
            <div>
              <strong>Admin User</strong>
              <span>Super Admin</span>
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
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <div>
              <div className="breadcrumb">
                Workspace <ChevronRight size={13} /> {activePage}
              </div>
              <h1>{activePage}</h1>
              <p>Manage your marketplace at a glance.</p>
            </div>
          </div>

          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders..."
              />
            </label>
            <button className="notification-button" aria-label="Notifications">
              <Bell size={19} />
              <span />
            </button>
            <div className="topbar-avatar">MY</div>
          </div>
        </header>

        <div className="content">
          {activePage === "Overview" ? (
            <>
              <section className="welcome">
                <div>
                  <h2>Welcome back, Admin ✨</h2>
                  <p>Here's what's happening with your store today.</p>
                </div>
                <button
                  className="primary-button"
                  onClick={() => setActivePage("Products")}
                >
                  + Add product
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
                      <span>vs. last month</span>
                    </div>
                  </article>
                ))}
              </section>

              <section className="middle-grid">
                <article className="panel revenue-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Revenue overview</h3>
                      <p>Weekly sales performance</p>
                    </div>
                    <select defaultValue="week">
                      <option value="week">This week</option>
                      <option value="month">This month</option>
                    </select>
                  </div>

                  <div className="revenue-total">
                    <strong>$42,890</strong>
                    <span>+12.8%</span>
                  </div>

                  <div className="chart">
                    {[45, 68, 53, 82, 63, 94, 76].map(
                      (height, index) => (
                        <div className="chart-column" key={index}>
                          <div
                            className={`chart-bar ${index === 5 ? "highlight" : ""
                              }`}
                            style={{ height: `${height}%` }}
                          />
                          <span>
                            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </article>

                <article className="panel summary-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Order summary</h3>
                      <p>Monthly order breakdown</p>
                    </div>
                    <MoreHorizontal size={20} />
                  </div>

                  <div className="summary-total">1,284</div>
                  <p className="summary-caption">Total orders this month</p>

                  <div className="progress-track">
                    <div className="progress-completed" />
                    <div className="progress-processing" />
                    <div className="progress-pending" />
                  </div>

                  <div className="legend-row">
                    <span><i className="dot purple" /> Completed</span>
                    <strong>745</strong>
                  </div>
                  <div className="legend-row">
                    <span><i className="dot blue" /> Processing</span>
                    <strong>308</strong>
                  </div>
                  <div className="legend-row">
                    <span><i className="dot orange" /> Pending</span>
                    <strong>154</strong>
                  </div>
                  <div className="legend-row">
                    <span><i className="dot gray" /> Cancelled</span>
                    <strong>77</strong>
                  </div>
                </article>
              </section>

              <section className="panel orders-panel">
                <div className="panel-heading orders-heading">
                  <div>
                    <h3>Recent orders</h3>
                    <p>Latest transactions on your marketplace</p>
                  </div>
                  <button
                    className="secondary-button"
                    onClick={() => setActivePage("Orders")}
                  >
                    View all orders <ChevronRight size={15} />
                  </button>
                </div>

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>ORDER ID</th>
                        <th>CUSTOMER</th>
                        <th>PRODUCT</th>
                        <th>AMOUNT</th>
                        <th>STATUS</th>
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
                              className={`status status-${order.status
                                .toLowerCase()
                                .replaceAll(" ", "-")}`}
                            >
                              {order.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredOrders.length === 0 && (
                    <p className="empty-state">No matching orders found.</p>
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
              <h2>{activePage}</h2>
              <p>
                The {activePage.toLowerCase()} module is ready to be connected
                to your NEXUS backend API.
              </p>
              <button
                className="primary-button"
                onClick={() => setActivePage("Overview")}
              >
                Back to overview
              </button>
            </section>
          )}

          <footer className="footer">
            <span>© 2026 NEXUS Commerce</span>
            <span><i /> All systems operational</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
