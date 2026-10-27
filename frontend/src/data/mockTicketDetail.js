export const MOCK_TICKET_DETAIL = {
  id: '#TCK-9428',
  rawId: 'TCK-9428',
  title: '#TCK-9428: Payment Gateway Error: 3D Secure timeout during checkout',
  status: 'OPEN',
  priority: 'High Priority',
  category: 'Payment & Escrow',
  breachCountdown: 'Breach in 07m 42s',
  slaPercentage: 82,
  slaEscalationTier: 'Tier-1 Escalation SLA',
  slaWindowText: 'Critical Window Active',
  submittedVia: 'Submitted via Web Portal',
  submittedAt: 'Oct 24, 2026 at 14:22 UTC',
  refCode: '#TX-994182',
  engineStatus: 'Stripe 3DS2 Engine',
  assignedSpecialist: {
    name: 'Sarah Jenkins',
    role: 'Escrow Operations',
    initials: 'SJ',
  },
  queueRouting: 'Payment & Escrow Operations',
  tags: ['#escrow-hold', '#3ds-timeout', '#vip-collector', '#lot-409'],

  timelineMessages: [
    {
      id: 'msg-1',
      type: 'customer',
      author: {
        name: 'Jonathan Vance',
        role: 'COLLECTOR VIP',
        id: '#USR-84920',
        clientSince: 'Client since May 2021',
        avatar:
          'https://lh3.googleusercontent.com/aida-public/AB6AXuBwu3m7HNDyCfo53cZpvWyWus0bTKykvSXlixjIQgzY2mZagDSo2G0FnV8fY0UnMwaFy6O1rV-Hgx9LpFcwnAe5e_f6GDyTTk8ggXl3MBOhx3dxL0bnaGg-sKn-z8yZ5XOkjpCQcHGR8mijsKVvZbpEuX2_nOCfSpA-xr_5BYUW_Y6ZCsLNbELU9sM5IJI3Ml1ilCj6n9w4wcS6EEkbI2D9e3EXqs8jr40Zz5m4QiEIcp6tpAGk8Bt6',
      },
      timeAgo: '8 minutes ago',
      content: [
        'Hello Support, I was attempting to complete payment for Auction Lot #409 (Leica M3 Rangefinder) for $4,850.00. The 3D Secure verification modal froze at 99%, but my banking app immediately debited the funds ($4,850.00).',
        'However, the NEXUS checkout screen shows "Payment Failed - Session Expired" and the lot is still listed as awaiting payment. Can you please check the escrow transaction log and confirm my payment so the seller doesn\'t cancel the win? Screenshot attached.',
      ],
      attachment: {
        name: 'checkout_error_3ds_timeout.png',
        size: '1.2 MB • PNG Image',
        icon: 'image',
      },
    },
    {
      id: 'msg-2',
      type: 'system',
      title: 'System Audit Event:',
      text: 'Escrow Webhook received with status PENDING_CONFIRMATION from Stripe at 14:23:05 UTC. Auth ID: auth_3ds_881920',
      timeAgo: '6m ago',
    },
    {
      id: 'msg-3',
      type: 'internal_note',
      author: {
        name: 'Sarah Jenkins',
        role: 'Senior Escrow Specialist',
        initials: 'SJ',
      },
      badge: 'Staff Only Note',
      text: 'Checked Stripe dashboard. Funds are indeed pre-authorized in escrow holding account vault_escrow_882. Payment intent pi_3N4x99 needs manual capture or re-sync webhook to mark the order as funded. Pinging @DavidNguyen from Escrow Engineering to flush the lock.',
      timeAgo: 'Logged 5m ago',
    },
    {
      id: 'msg-4',
      type: 'agent',
      author: {
        name: 'Elena Rostova',
        role: 'Tier 1 Support Agent',
        desk: 'NEXUS Escrow Desk',
        avatar:
          'https://lh3.googleusercontent.com/aida-public/AB6AXuAF3xm3-BOFKnFcbSkwl6YpvSSQx1J63kj-nFmNQ8vFewCfkKlZz2aTsj8dW3gFzET3B-ffjBWk9qS-iHCXtNNcJWf5Z7DKlF5wgHQ7xf8wkvIG8xe4DpaN73IDb_a0lJ4Q7RrqAl5pYSGPO1_CC8SVclxbtxV6_xeNIDskCbriDUVCjdcgxHk2BAxBgYtMPAEGZuMKrhINtGXUNjXWDdkJZWUr6eNv5H-VefF7g48g6AlU-BXHH1MQ',
      },
      statusText: 'Delivered',
      timeAgo: '2 minutes ago',
      content: [
        'Hello Mr. Vance, thank you for reaching out promptly.',
        'We have located your transaction in our escrow holding vault ($4,850.00 is safely bonded and protected). Our engineering team is currently synchronizing the 3D Secure receipt with Auction Lot #409. Your winning bid is 100% secured and the seller has been notified not to release or cancel the lot.',
        'We will update you with the finalized Order ID and escrow release receipt within 15 minutes.',
      ],
    },
  ],

  quickTemplates: [
    {
      id: 'macro-1',
      label: 'VIP Payment Assurance (Applied)',
      text: "Hi Jonathan, Escrow Engineering has manually settled transaction auth_3ds_881920. Lot #409 is now officially marked as 'Paid & Escrow Verified'. You will receive the shipping authorization notice shortly.",
    },
    {
      id: 'macro-2',
      label: 'Escrow Confirmation Sent',
      text: 'Good day. We have confirmed receipt of funds into the multi-sig escrow depository. The transaction has been released to logistics processing.',
    },
    {
      id: 'macro-3',
      label: 'Request Bank Statement',
      text: 'To proceed with manual wire/card reconciliation, please provide a signed banking transaction slip showing the clearing reference number.',
    },
    {
      id: 'macro-4',
      label: 'Standard 3DS Troubleshooting',
      text: 'Please ensure that your mobile banking verification notification has been approved and that browser pop-ups are allowed during 3D Secure authentication.',
    },
  ],

  customer360: {
    name: 'Jonathan Vance',
    email: 'j.vance@vancetech.io',
    phone: '+1 (555) 234-8901',
    tier: 'VIP TIER',
    trustScore: 98,
    kycLevel: 'KYC Level 2 Complete • Bonded Identity',
    avatar:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAuyibtHaeBlQ3f8n0SoqNuHDe1Mo8eaEbXrPiun1AQ8X79n4EvFIsvDQ9Zrdwj296z_zrFn0cfLzV5ILwgGPylBGDKvAtKKQFq0f_IFl2vWRtUvTuyP7AbuRg_2pOQS9CtULErUil3yadV29Oc-VfRxdTrdryaS9wKi-TyXK5mS50v2Bo0frNxKTpKc7asINn753VPI2TSMDIHNiSAA-kOWnVk0qwsGeuCvPzJ9-V3lDcuGhD2eIQ-',
    stats: [
      { label: 'Lifetime Spent', value: '$148,500.00' },
      { label: 'Completed Orders', value: '42 Lots' },
      { label: 'Won Auctions', value: '18 Successful' },
      { label: 'Open Disputes', value: '1 (This Ticket)' },
    ],
  },

  lotContext: {
    lotNumber: 'Lot #409',
    itemTitle: 'Leica M3 Rangefinder (1956)',
    itemMeta: 'Single Stroke • Serial #821092',
    price: '$4,850.00 USD',
    escrowStatus: 'Bonded in Vault',
    sellerEntity: 'Vintage Vault Ltd',
    merchantStatus: 'Merchant VIP (#USR-2018)',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCaNkJ3Gd2yGfxkE3bBTLQyJUqpMsvhZq7MTfuXL43Wokh9uHqfVywwHf5RIPjnHorG0ZHzQMQhqmUqmLO6VoqV5K-y6YG5RpkJcI3cecdO2akb3uc6ocHh5r_R159h1nyXuqhyW35zah6An9CI1jim49-sqdePib0qQmQrhKa-FHAylX3e8HJRqCQ__slvqZ-c1mtcJdTSxhg7N2hcwEQ7mYo7Oprj-nJn6PhxUt_e21S5H345a5T8',
  },

  slaPerformance: {
    overallRate: '99.4% On-Track',
    milestones: [
      {
        label: 'First Response SLA',
        sub: 'Met in 4m 12s (Target: ≤ 15m)',
        icon: 'check_circle',
        color: 'text-emerald-600',
      },
      {
        label: 'Next Resolution SLA',
        sub: '1h 45m remaining (Target: ≤ 2h 00m)',
        icon: 'timelapse',
        color: 'text-[#E46E2E]',
      },
    ],
  },
}
