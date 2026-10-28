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
  userSearch: 'j.vance@vancetech.io',
  associatedUser: {
    id: '#USR-10492',
    name: 'Jonathan Vance',
    email: 'j.vance@vancetech.io',
    tier: 'Tier 3 VIP Collector',
    kycStatus: 'KYC Clean',
    initials: 'JV',
  },
  entitySku: 'Auction Lot #409 (Patek 5711/1R)',
  associatedEntity: {
    title: 'Patek Philippe Nautilus 5711/1R',
    vaultStatus: 'Vault Status: Escrow Depository NYC',
    value: '$142,500 USD',
    icon: 'gavel',
  },
  escrowHoldToggle: true,
  subject: 'Dispute Flag: Multi-Sig Gateway 3D-Secure timeout during final clearing',
  description: `Buyer reported that their authenticated high-value wire transfer ($142,500.00 USD) encountered a clearing timeout during Lot #409 closure. \nCustomer states the funds have left their private banking custody account at J.P. Morgan, yet the Nexus smart settlement protocol shows 'Awaiting Multi-Sig Signatures'.\n\nInitial Action Required:\n1. Verify inbound SWIFT / Fedwire confirmation message ID with treasury partner.\n2. Confirm custodial holding state in Escrow Vault #NY-04.\n3. Keep buyer and seller notified under High Priority SLA response threshold.`,
  attachments: [
    {
      id: 'att-1',
      name: 'JPM_Wire_Disbursement_Receipt_Lot409.pdf',
      size: '1.8 MB',
      uploadTime: 'Uploaded 4m ago',
      hashVerified: true,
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
