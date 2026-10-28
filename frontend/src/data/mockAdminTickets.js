export const TICKET_CATEGORIES = [
  { value: 'escrow', label: 'Payment & Escrow Settlement' },
  { value: 'auction', label: 'Live Auction Dispute / Anti-Sniping' },
  { value: 'logistics', label: 'Courier & Armored Logistics' },
  { value: 'authenticity', label: 'Physical Authenticity & Grading' },
  { value: 'vault', label: 'Escrow Vault Custody & Release' },
  { value: 'kyc', label: 'Security, AML & KYC Verification' },
]

export const TICKET_CHANNELS = [
  { value: 'web', label: 'Web Portal Ingestion' },
  { value: 'phone', label: 'Direct VIP Phone Line' },
  { value: 'webhook', label: 'Automated Escrow Webhook Exception' },
  { value: 'concierge', label: 'Executive Concierge Desk' },
  { value: 'audit', label: 'Automated Compliance Sentinel' },
]

export const PRIORITY_CONFIG = {
  urgent: {
    label: 'Critical SLA',
    timeText: 'Target First Response ≤ 15 mins',
    tierText: 'Tier 1 Escalation',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600 animate-ping',
  },
  high: {
    label: 'High SLA',
    timeText: 'Target First Response ≤ 1 hour',
    tierText: 'Tier 1 Escalation',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  medium: {
    label: 'Medium SLA',
    timeText: 'Target First Response ≤ 4 hours',
    tierText: 'Tier 2 Escalation',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    dotClass: 'bg-blue-500',
  },
  low: {
    label: 'Standard SLA',
    timeText: 'Target First Response ≤ 24 hours',
    tierText: 'Tier 3 Escalation',
    badgeClass: 'bg-gray-100 text-gray-800 border-gray-300',
    dotClass: 'bg-gray-400',
  },
}

export const INITIAL_TICKET_STATE = {
  category: 'escrow',
  priority: 'high',
  channel: 'web',
  userSearch: '',
  associatedUser: null,
  entitySku: '',
  associatedEntity: null,
  escrowHoldToggle: false,
  subject: '',
  description: '',
  attachments: [],
}

export const MOCK_CREATE_TICKET_FORM = {
  category: 'escrow',
  priority: 'high',
  channel: 'web',
  userSearch: 'Jonathan Vance',
  associatedUser: {
    name: 'Jonathan Vance',
    initials: 'JV',
    role: 'VIP Collector',
    tier: 'Tier 3 VIP Collector',
    kycStatus: 'KYC Tier 3',
    id: '#USR-10492',
    avatar:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBwu3m7HNDyCfo53cZpvWyWus0bTKykvSXlixjIQgzY2mZagDSo2G0FnV8fY0UnMwaFy6O1rV-Hgx9LpFcwnAe5e_f6GDyTTk8ggXl3MBOhx3dxL0bnaGg-sKn-z8yZ5XOkjpCQcHGR8mijsKVvZbpEuX2_nOCfSpA-xr_5BYUW_Y6ZCsLNbELU9sM5IJI3Ml1ilCj6n9w4wcS6EEkbI2D9e3EXqs8jr40Zz5m4QiEIcp6tpAGk8Bt6',
    email: 'jvance@vanceholdings.ch',
    phone: '+41 79 123 4567',
    activeDisputes: 1,
    escrowLockedTotal: '$142,500 USD',
  },
  entitySku: 'LOT-409',
  associatedEntity: {
    sku: 'LOT-409',
    title: 'Patek Philippe Nautilus 5711/1R',
    description:
      '18K Rose Gold, Factory Sealed, Complete Set with Box & Papers (2023)',
    category: 'Fine Watches & Horology',
    currentBid: '$142,500 USD',
    reserveMet: true,
    seller: {
      name: 'Horology Vault Geneva',
      id: '#SLR-9812',
    },
    escrowStatus: 'HELD_PENDING_SETTLEMENT',
  },
  escrowHoldToggle: true,
  subject: '3D Secure settlement exception on wire transfer',
  description:
    'Customer wire transfer was debited but the automated webhook did not clear the pending escrow lock.',
  attachments: [
    {
      id: 'att-1',
      name: 'JPM_Wire_Disbursement_Receipt_Lot409.pdf',
      size: '2.4 MB',
      type: 'pdf',
      hash: 'sha256:8f2a9e...',
    },
  ],
}

export const MOCK_ROUTING_INFO = {
  lead: {
    name: 'Marcus Kane',
    role: 'Dispute Resolution Officer',
    initials: 'MK',
    status: 'Online',
  },
  escalationTeam: 'Escrow & Treasury Operations',
}

export const MOCK_DISPUTE_POLICIES = [
  'Lot #409 lock freezes disbursement for 72 hours max unless extended by an executive arbitrator.',
  'Both Buyer (#USR-10492) and Seller will receive an instantaneous cryptographically stamped notification via email and portal push.',
  'Failure to respond within 15 minutes initiates automated SMS page to Duty Operations Manager.',
]

export const MOCK_USER_TICKETS = [
  {
    id: '#TCK-9902',
    status: 'RESOLVED',
    statusClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    title: 'KYC Tier 3 Identity Verification Approval',
    meta: 'Closed 12 days ago • Marcus Kane',
  },
  {
    id: '#TCK-8421',
    status: 'RESOLVED',
    statusClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    title: 'Courier Transit Insurance declaration Lot #312',
    meta: 'Closed Nov 2025 • Logistics Support',
  },
]
