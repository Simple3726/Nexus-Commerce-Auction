export const MOCK_DISPUTE_METRICS = {
  quickChips: {
    activeDisputes: '18 Open Cases',
    escrowLocked: '$24,850.00 USD',
    avgResolutionSla: '4.8h (Target ≤ 12h)',
  },
  overview: {
    totalDisputes: {
      count: '412',
      badge: '-12% MoM',
      backlog: '18 Open & Under Review',
    },
    escrowHold: {
      amount: '$24,850.00',
      badge: 'Safe Bonded',
      lockedCount: '14 Transactions Locked',
    },
    avgResolutionTime: {
      time: '4.8 Hours',
      badge: '98.2% on-time',
      target: 'Target SLA ≤ 12h',
    },
    reputationFlags: {
      count: '7 Flagged',
      badge: 'Priority',
      primaryCause: 'Defamation & Slander',
    },
  },
}

export const MOCK_ADMIN_DISPUTES = [
  {
    id: 'DSP-8821',
    createdTime: '2h ago',
    type: 'order',
    typeBadge: 'Counterfeit Claim',
    typeBadgeColor: 'bg-[#F4F4F0] text-[#222222]',
    buyer: {
      name: 'Elena Rostova',
      initials: 'ER',
      id: 'USR-9941',
      trustScore: 98,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    seller: {
      name: 'Vintage Vault Ltd',
      initials: 'VV',
      id: 'USR-2018',
      trustScore: 72,
      bg: 'bg-[#1B1B1B]',
      textColor: 'text-[#FFFFFF]',
    },
    item: {
      title: 'Auction Lot #409 (Leica M3)',
      category: 'High-Value Collectibles',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDmqZlcE4LdBafGZerYBdEQLzmLb-Geo4tCJ7b8ZMmBDg3hoWpMMvJiYR_XNUe-0-ERvVgRUx_oJBz6m2dxhf2dpOLQmNajkXnqKD4Isn-PbzJLqFVOv-__9DEEj_sxibMhqAvsDOyXNg4K2pr-pwqZnnALcc-0SivtSAd7whkqEL0Z3r2EXRnAgNFluYqWBKI8_Ltij_vNeAYLLk4KMeesbKD0cUO1kCxxYWE3dHh7tADmXBe0gTCL',
      escrowAmount: '$4,850.00 Escrow',
      escrowState: 'locked',
    },
    reason: {
      title: 'Serial Verification Mismatch',
      description:
        'Counterfeit Authenticity claim: serial number on chassis does not match Swiss registry certificate supplied by merchant.',
      attachments: '4 Documents',
      slaCountdown: 'SLA: 1h 45m remaining',
      slaUrgent: true,
    },
    status: 'OPEN',
    priority: 'high',
    evidence: [
      {
        name: 'Leica_Swiss_Registry_Certificate.pdf',
        size: '1.8 MB',
        uploader: 'Buyer (Elena Rostova)',
        date: 'Today at 10:14 AM',
      },
      {
        name: 'Chassis_Macro_Engraving_Inspection.jpg',
        size: '4.2 MB',
        uploader: 'Buyer (Elena Rostova)',
        date: 'Today at 10:20 AM',
      },
      {
        name: 'Original_Acquisition_Receipt_1998.pdf',
        size: '2.4 MB',
        uploader: 'Seller (Vintage Vault Ltd)',
        date: 'Today at 11:05 AM',
      },
    ],
    timeline: [
      {
        time: 'Today 09:30 AM',
        event: 'Dispute filed by Buyer under §4.1 Authenticity Guarantee.',
        actor: 'Elena Rostova',
      },
      {
        time: 'Today 09:30 AM',
        event: 'Escrow vault #ESC-9481 automatically locked ($4,850.00 USD).',
        actor: 'Nexus Escrow Daemon',
      },
      {
        time: 'Today 11:05 AM',
        event: 'Seller responded with provenance documentation.',
        actor: 'Vintage Vault Ltd',
      },
    ],
  },
  {
    id: 'DSP-8819',
    createdTime: '5h ago',
    type: 'auction',
    typeBadge: 'Auction Non-Payment',
    typeBadgeColor: 'bg-[#EFF6FF] text-[#2563EB]',
    buyer: {
      name: 'Tomás Korhonen',
      initials: 'TK',
      id: 'USR-5589',
      trustScore: 41,
      bg: 'bg-[#474746]',
      textColor: 'text-[#FFFFFF]',
    },
    seller: {
      name: 'Marcus Gray',
      initials: 'MG',
      id: 'USR-7102',
      trustScore: 95,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    item: {
      title: 'Auction Lot #407 (Rolex Explorer)',
      category: 'Timepieces',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAZETZ1nw55tyDgdBG4HTSnrhpjx3NNKKC2S0viaEoQ9xzxD46yVkbqDwEqrXwWNB8fzUW9oUQ8ERi6KQcvqEeIswMq2Yw81kHcQkB5twrCi8cc_NVcLM4B5ZLWpzpHRR7IdX70uAqMftrNNX_1GnyzLkRM_-U7Uics64QT7COdXfR-7JsKK0JAOrQbycx3vqPJwvmbACqmkzd3WYzDzFIP9vo8D5rdVfNWMB7qys1Gzl4yfTQS7Sft',
      escrowAmount: '$9,200.00 Bidded',
      escrowState: 'bidded',
    },
    reason: {
      title: 'Sniping Window Non-Settlement',
      description:
        'Winning bidder failed to settle escrow deposit within 24h anti-sniping window; seller requesting lot forfeiture and secondary offer.',
      badge1: 'Window Expired',
      badge2: 'Bidder Penalization Pending',
    },
    status: 'UNDER REVIEW',
    priority: 'normal',
    evidence: [
      {
        name: 'Anti_Sniping_Auction_Audit_Log.json',
        size: '142 KB',
        uploader: 'System Audit',
        date: 'Today at 07:15 AM',
      },
      {
        name: 'Payment_Reminder_Notice_Dispatch.eml',
        size: '28 KB',
        uploader: 'System Mailer',
        date: 'Today at 07:30 AM',
      },
    ],
    timeline: [
      {
        time: 'Yesterday 06:00 PM',
        event: 'Auction closed with winning bid $9,200.00 by USR-5589.',
        actor: 'Auction Engine',
      },
      {
        time: 'Today 06:00 AM',
        event: 'Escrow payment deadline expired (24h breach).',
        actor: 'Settlement Service',
      },
      {
        time: 'Today 07:10 AM',
        event: 'Seller requested lot forfeiture & secondary offer dispatch.',
        actor: 'Marcus Gray',
      },
    ],
  },
  {
    id: 'DSP-8815',
    createdTime: '9h ago',
    type: 'rating',
    typeBadge: 'Defamatory Review',
    typeBadgeColor: 'bg-[#FEE2E2] text-[#DC2626]',
    buyer: {
      name: 'Kyle Lind',
      initials: 'KL',
      id: 'USR-8902',
      trustScore: 84,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    seller: {
      name: 'AudioDomain Prime',
      initials: 'AD',
      id: 'USR-1102',
      trustScore: 99,
      bg: 'bg-[#1B1B1B]',
      textColor: 'text-[#FFFFFF]',
    },
    item: {
      title: 'Review #REV-9912',
      category: 'Rating Moderation',
      icon: 'rate_review',
      escrowAmount: '★ 1.0 (Flagged Slander)',
      escrowState: 'rating',
    },
    reason: {
      title: 'Retaliatory Coercion Complaint',
      description:
        'Retaliatory 1-star review containing abusive slander against merchant following an attempted unapproved off-platform warranty bribe.',
      badge1: 'Chat Logs Backed',
      badge1Verified: true,
    },
    status: 'OPEN',
    priority: 'normal',
    evidence: [
      {
        name: 'Off_Platform_Coercion_Chat_Export.pdf',
        size: '890 KB',
        uploader: 'Merchant Support',
        date: 'Yesterday at 11:45 PM',
      },
      {
        name: 'Reported_Review_Transcript.txt',
        size: '12 KB',
        uploader: 'Audit Bot',
        date: 'Today at 02:00 AM',
      },
    ],
    timeline: [
      {
        time: 'Yesterday 10:15 PM',
        event: 'Review published with 1.0 rating.',
        actor: 'Kyle Lind',
      },
      {
        time: 'Yesterday 11:45 PM',
        event: 'Merchant flagged review for defamatory extortion.',
        actor: 'AudioDomain Prime',
      },
    ],
  },
  {
    id: 'DSP-8812',
    createdTime: '14h ago',
    type: 'order',
    typeBadge: 'Condition Mismatch',
    typeBadgeColor: 'bg-[#F4F4F0] text-[#222222]',
    buyer: {
      name: 'Claire Wallace',
      initials: 'CW',
      id: 'USR-3199',
      trustScore: 91,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    seller: {
      name: 'OpticStudio EU',
      initials: 'OS',
      id: 'USR-6411',
      trustScore: 88,
      bg: 'bg-[#1B1B1B]',
      textColor: 'text-[#FFFFFF]',
    },
    item: {
      title: 'Order #NX-10479',
      category: 'Optics & Sensors',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDHcxRmA76_WKXd2ncK4wKEsfZM_SSEQUsXrcu9oOSapXeq5FsGQAzf4ybkW2NQxRx0IKEn3c8qRRJFGQ2aejm3WBxjpzTq8VxthTmzdjCLVH07ZaJ-Ncm6OjZzSHcuD0SmLnuD9tcYIp9DC2HnVGYqKMKPwyBAUkgqq9gCPke2DjZwVSwQOHTdkRW-46nxx8UTU5d4UrDJT6u4lXJN2ivIkN_ekjvTxAYOJ6uX9_oFKhNaiGoVh1tq',
      escrowAmount: '$1,750.00 Escrow',
      escrowState: 'locked',
    },
    reason: {
      title: 'Unlisted Sensor / Optical Scratches',
      description:
        'Item arrived with unlisted hairline scratch on optical element not disclosed in lot description photos. Inspection team reviewing buyer RAW files.',
      badge1: 'Optical Lab Report Pending',
    },
    status: 'UNDER REVIEW',
    priority: 'normal',
    evidence: [
      {
        name: 'Front_Element_Focal_Scratch_Macro.raw',
        size: '34.2 MB',
        uploader: 'Buyer (Claire Wallace)',
        date: 'Yesterday at 04:12 PM',
      },
      {
        name: 'Original_Listing_HighRes_Archive.zip',
        size: '18.4 MB',
        uploader: 'Seller (OpticStudio EU)',
        date: 'Yesterday at 06:30 PM',
      },
    ],
    timeline: [
      {
        time: 'Yesterday 03:00 PM',
        event: 'Parcel delivered by FedEx Express.',
        actor: 'Carrier Sync',
      },
      {
        time: 'Yesterday 04:15 PM',
        event: 'Dispute opened for physical item defect.',
        actor: 'Claire Wallace',
      },
    ],
  },
  {
    id: 'DSP-8809',
    createdTime: '1d ago',
    type: 'order',
    typeBadge: 'Lost Transit',
    typeBadgeColor: 'bg-[#DCFCE7] text-[#16A34A]',
    buyer: {
      name: 'Julian Hayes',
      initials: 'JH',
      id: 'USR-4299',
      trustScore: 96,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    seller: {
      name: 'Nordic Audio Gear',
      initials: 'NG',
      id: 'USR-3910',
      trustScore: 94,
      bg: 'bg-[#1B1B1B]',
      textColor: 'text-[#FFFFFF]',
    },
    item: {
      title: 'Order #NX-10482',
      category: 'Studio Gear',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuBsLLql2QJyDb6G-YTWJybt6JsUDiwEkvf9SOxkDh55-1kuQi_FkEEYkmlpKHfcDCrg2jCxq1qu-Ev9oCkBtXnOQZu-v4s5UqmYK5SkJV9NQx70ozgY8nl9-OC2wOpDh-Ev-YlWFRbiA-mPUwcTlzzXsj1eVuzsf5pfuXpyklje4FYOA_65pKLpoTk9db_94QvNWne_U34Krh3Is-FYhLlLaCN3gQayY_gv8rnkUFq0WH9MLfQFMESm',
      escrowAmount: '$3,100.00 Released',
      escrowState: 'released',
    },
    reason: {
      title: 'Carrier Confirmed Signature POD',
      description:
        'Seller submitted DHL Express cryptographically signed delivery POD matching registered recipient GPS coordinates; claim resolved.',
      badge1: 'Buyer acknowledged delivery receipt',
      badge1Verified: true,
    },
    status: 'RESOLVED',
    priority: 'normal',
    evidence: [
      {
        name: 'DHL_Digital_Signature_POD_Coordinates.pdf',
        size: '1.2 MB',
        uploader: 'DHL API Gateway',
        date: '2 days ago',
      },
    ],
    timeline: [
      {
        time: '3 days ago',
        event: 'Dispute opened for non-receipt of package.',
        actor: 'Julian Hayes',
      },
      {
        time: '1 day ago',
        event: 'Cryptographic proof of delivery validated; Escrow released to seller.',
        actor: 'Nexus Dispute Resolution Arbitrator',
      },
    ],
  },
  {
    id: 'DSP-8804',
    createdTime: '2d ago',
    type: 'escrow',
    typeBadge: 'Escrow Claim',
    typeBadgeColor: 'bg-[#F4F4F0] text-[#222222]',
    buyer: {
      name: 'Stefan Zweig',
      initials: 'SZ',
      id: 'USR-2091',
      trustScore: 97,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    seller: {
      name: 'Apex Horology Ltd',
      initials: 'AX',
      id: 'USR-7703',
      trustScore: 89,
      bg: 'bg-[#1B1B1B]',
      textColor: 'text-[#FFFFFF]',
    },
    item: {
      title: 'Auction Lot #398 (Tourbillon)',
      category: 'High Horology',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCG_aWHt5QMtjgA2oEwxEJ28O1y3fIn9zMWSO9lzRvAJ0sELys9UdRmOY48WtpnSomKXPcS4l-w9p0E-y1y9OLG9gZj7pFL4_dGep--l-qP7rfX_Lc6OcMOUWL0UxMZorrxUqF_nz29P4Ve3kN4mgyxWt__iULnBEe3hxJWo6dEbUew_1ojK5IkoNx0IY9uZa9sich6gIKb1bTLYnEVFY08q0i8Likvhm-tkXXYefV4SIos6Ke5NvHG',
      escrowAmount: '$5,950.00 Escrow',
      escrowState: 'locked',
    },
    reason: {
      title: 'Warranty Card Missing from Parcel',
      description:
        'Escrow frozen pending provision of the manufacturer stamped international guarantee card promised in verified auction catalog.',
      badge1: 'Merchant courier tracking additional envelope',
    },
    status: 'UNDER REVIEW',
    priority: 'freeze',
    evidence: [
      {
        name: 'Box_Unboxing_Video_Inspection.mp4',
        size: '56.8 MB',
        uploader: 'Buyer (Stefan Zweig)',
        date: '2 days ago',
      },
    ],
    timeline: [
      {
        time: '2 days ago',
        event: 'Dispute opened for missing warranty documentation.',
        actor: 'Stefan Zweig',
      },
      {
        time: 'Yesterday',
        event: 'Seller dispatched separate DHL express envelope with stamped guarantee booklet.',
        actor: 'Apex Horology Ltd',
      },
    ],
  },
  {
    id: 'DSP-8798',
    createdTime: '3d ago',
    type: 'rating',
    typeBadge: 'Rating & Review Flag',
    typeBadgeColor: 'bg-[#F4F4F0] text-[#434343]',
    buyer: {
      name: 'Daniel Althaus',
      initials: 'DA',
      id: 'USR-1088',
      trustScore: 79,
      bg: 'bg-[#E5E2E1]',
      textColor: 'text-[#222222]',
    },
    seller: {
      name: 'Komorebi Books',
      initials: 'KB',
      id: 'USR-9120',
      trustScore: 98,
      bg: 'bg-[#1B1B1B]',
      textColor: 'text-[#FFFFFF]',
    },
    item: {
      title: 'Review #REV-9884',
      category: 'First Edition Prints',
      icon: 'menu_book',
      escrowAmount: 'Settled Administratively',
      escrowState: 'closed',
    },
    reason: {
      title: 'Inappropriate Content Removal',
      description:
        'Offensive review comment contained personal contact data. Content suppressed and buyer warning issued under Terms §9.3.',
      badge1: 'Case marked closed by Compliance Superuser',
    },
    status: 'CLOSED',
    priority: 'normal',
    evidence: [
      {
        name: 'Suppressed_Review_Audit_Record.pdf',
        size: '140 KB',
        uploader: 'Compliance Team',
        date: '3 days ago',
      },
    ],
    timeline: [
      {
        time: '3 days ago',
        event: 'Content flagged by automated PII redaction filter.',
        actor: 'Guardian AI Bot',
      },
      {
        time: '3 days ago',
        event: 'Superuser confirmed review suppression & closed dispute ticket.',
        actor: 'Compliance Superuser',
      },
    ],
  },
]
