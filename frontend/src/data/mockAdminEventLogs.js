export const MOCK_EVENT_METRICS = {
  indicators: {
    ingestionRate: '1,420 events/min',
    retention: '90 Days Hot',
    streamHealth: '99.99% Guaranteed',
  },
  overview: {
    totalEvents: {
      count: '2,418,920',
      badge: '+5.8%',
      note: 'Automated event pipeline active',
    },
    securityAuth: {
      count: '184,310',
      badge: '12 isolated',
      note: '12 anomalies auto-quarantined',
    },
    commerceBidStream: {
      count: '892,440',
      badge: '99.4% TPS',
      note: 'Live auction bids & checkout payloads',
    },
    deadLetterFailures: {
      count: '0 Failures',
      badge: 'Clean DLQ',
      note: 'Zero unhandled event errors in queue',
    },
  },
}

export const MOCK_ADMIN_EVENT_LOGS = [
  {
    id: 'evt_9a04fbc8-21d3',
    timestamp: 'May 18, 2026 • 14:28:42',
    relativeTime: '12s ago • 14:28:42.894',
    action: 'OrderCreated',
    service: 'commerce-engine',
    severity: 'SUCCESS',
    message:
      'Order #NX-10482 placed by user usr_84920 for 1x Vintage Rangefinder 35mm Camera ($1,250.00). Escrow locked via Vietcombank rail.',
    orderId: 'NX-10482',
    operator: {
      id: 'usr_84920',
      name: 'Elena Rostova',
      type: 'Client',
    },
    payload: {
      eventId: 'evt_9a04fbc8-21d3-4882-990a',
      eventType: 'OrderCreated',
      timestamp: '2026-05-18T14:28:42.894Z',
      version: '1.4.0',
      source: {
        service: 'commerce-engine',
        cluster: 'prod-useast-node-04',
        traceId: 'trc_849204810291',
      },
      actor: {
        type: 'USER',
        userId: 'usr_84920',
        name: 'Elena Rostova',
        ipAddress: '198.51.100.18',
        geo: 'DE-BER',
      },
      payload: {
        orderId: 'NX-10482',
        currency: 'USD',
        totalAmount: 1250.0,
        escrowProvider: 'Vietcombank Rail',
        items: [
          {
            sku: 'CAM-VINT-35MM',
            description: 'Vintage Rangefinder 35mm Camera',
            qty: 1,
            unitPrice: 1250.0,
          },
        ],
      },
      metadata: {
        signature: '0x4a9f...38bc',
        schemaRef: 'schemas.nexus.io/events/v1/OrderCreated.json',
      },
    },
  },
  {
    id: 'evt_8c22718e-49b0',
    timestamp: 'May 18, 2026 • 14:28:19',
    relativeTime: '35s ago • 14:28:19.412',
    action: 'BidPlaced',
    service: 'live-auction-broker',
    severity: 'INFO',
    message:
      'Bid of $320.00 submitted on Auction Lot #409 by bidder usr_9941. Reserve threshold validated against auction spec.',
    lotId: '409',
    operator: {
      id: 'usr_9941',
      name: 'Marcus Gray',
      type: 'Bidder',
    },
    payload: {
      eventId: 'evt_8c22718e-49b0',
      eventType: 'BidPlaced',
      timestamp: '2026-05-18T14:28:19.412Z',
      version: '1.4.0',
      source: {
        service: 'live-auction-broker',
        traceId: 'trc_994104812390',
      },
      actor: {
        type: 'USER',
        userId: 'usr_9941',
        name: 'Marcus Gray',
      },
      payload: {
        lotId: '409',
        bidAmount: 320.0,
        currency: 'USD',
        status: 'ACCEPTED_LEADING',
      },
    },
  },
  {
    id: 'evt_e51b32d0-1088',
    timestamp: 'May 18, 2026 • 14:27:03',
    relativeTime: '1m 51s ago • 14:27:03.109',
    action: 'EscrowLocked',
    service: 'escrow-vault',
    severity: 'AUDIT',
    message:
      'Collateral vault partition vlt_902 locked for transaction tx_77218. Hash root verified against ledger state tree.',
    operator: {
      id: 'svc-escrow-vault',
      name: 'Automated Daemon',
      type: 'System Daemon',
    },
    payload: {
      eventId: 'evt_e51b32d0-1088',
      eventType: 'EscrowLocked',
      timestamp: '2026-05-18T14:27:03.109Z',
      version: '1.4.0',
      source: {
        service: 'escrow-vault',
      },
      payload: {
        vaultId: 'vlt_902',
        transactionRef: 'tx_77218',
        amount: 1250.0,
        currency: 'USD',
        status: 'LOCKED',
      },
    },
  },
  {
    id: 'evt_33b8a1c9-770f',
    timestamp: 'May 18, 2026 • 14:26:44',
    relativeTime: '2m 10s ago • 14:26:44.602',
    action: 'UserLoggedIn',
    service: 'auth-service',
    severity: 'AUDIT',
    message:
      'Session token issued for admin_system (IP: 198.51.100.44 via MFA-TOTP hardware token). Device footprint validated.',
    operator: {
      id: 'auth-gateway-proxy',
      name: 'Edge Service (ap-east-1)',
      type: 'Gateway',
    },
    payload: {
      eventId: 'evt_33b8a1c9-770f',
      eventType: 'UserLoggedIn',
      timestamp: '2026-05-18T14:26:44.602Z',
      source: {
        service: 'auth-service',
      },
      payload: {
        userId: 'admin_system',
        authMethod: 'MFA_TOTP',
        ip: '198.51.100.44',
        hardwareToken: true,
      },
    },
  },
  {
    id: 'evt_1189acfe-9002',
    timestamp: 'May 18, 2026 • 14:25:00',
    relativeTime: '3m 54s ago • 14:25:00.001',
    action: 'AuctionSettled',
    service: 'live-auction-broker',
    severity: 'SUCCESS',
    message:
      'Auction Lot #406 concluded. Winning bid $4,850.00 awarded to user usr_31990. Settlement job queued.',
    lotId: '406',
    operator: {
      id: 'svc-auction-worker-04',
      name: 'System Daemon',
      type: 'System Daemon',
    },
    payload: {
      eventId: 'evt_1189acfe-9002',
      eventType: 'AuctionSettled',
      timestamp: '2026-05-18T14:25:00.001Z',
      source: {
        service: 'live-auction-broker',
      },
      payload: {
        lotId: '406',
        winningBid: 4850.0,
        winnerId: 'usr_31990',
        currency: 'USD',
      },
    },
  },
  {
    id: 'evt_7428ba1c-5524',
    timestamp: 'May 18, 2026 • 14:21:12',
    relativeTime: '7m 42s ago • 14:21:12.781',
    action: 'DisputeRaised',
    service: 'commerce-engine',
    severity: 'WARN',
    message:
      'Dispute ticket #DSP-9041 logged for Order #NX-10440: Buyer claims counterfeit provenance. Payout paused.',
    operator: {
      id: 'usr_10291',
      name: 'Tobias Vance',
      type: 'Buyer',
    },
    payload: {
      eventId: 'evt_7428ba1c-5524',
      eventType: 'DisputeRaised',
      timestamp: '2026-05-18T14:21:12.781Z',
      source: {
        service: 'commerce-engine',
      },
      payload: {
        disputeId: 'DSP-9041',
        orderId: 'NX-10440',
        reason: 'COUNTERFEIT_PROVENANCE_CLAIM',
        actionTaken: 'PAYOUT_PAUSED',
      },
    },
  },
  {
    id: 'evt_991823ab-61d0',
    timestamp: 'May 18, 2026 • 14:18:05',
    relativeTime: '10m 49s ago • 14:18:05.120',
    action: 'PayoutDispatched',
    service: 'escrow-vault',
    severity: 'SUCCESS',
    message:
      'Consignor net payout $14,290.00 processed to IBAN DE89••••••1099. SEPA Instant confirmation #SEP-99410.',
    operator: {
      id: 'svc-escrow-vault',
      name: 'Automated Clearing',
      type: 'System Daemon',
    },
    payload: {
      eventId: 'evt_991823ab-61d0',
      eventType: 'PayoutDispatched',
      timestamp: '2026-05-18T14:18:05.120Z',
      source: {
        service: 'escrow-vault',
      },
      payload: {
        payoutAmount: 14290.0,
        currency: 'EUR',
        recipientIban: 'DE89••••••1099',
        sepaRef: 'SEP-99410',
      },
    },
  },
  {
    id: 'evt_00281b33-e991',
    timestamp: 'May 18, 2026 • 14:15:31',
    relativeTime: '13m 23s ago • 14:15:31.993',
    action: 'UserRegistered',
    service: 'auth-service',
    severity: 'INFO',
    message:
      'New high-tier collector account enrolled for user usr_99540 (m.katsura@zenith.jp). Automated KYC level 1 approved.',
    operator: {
      id: 'notification-worker',
      name: 'Background Pipeline',
      type: 'Background Worker',
    },
    payload: {
      eventId: 'evt_00281b33-e991',
      eventType: 'UserRegistered',
      timestamp: '2026-05-18T14:15:31.993Z',
      source: {
        service: 'auth-service',
      },
      payload: {
        userId: 'usr_99540',
        email: 'm.katsura@zenith.jp',
        kycLevel: 1,
        status: 'ACTIVE',
      },
    },
  },
]
