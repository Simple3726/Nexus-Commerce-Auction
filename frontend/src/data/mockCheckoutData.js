/**
 * Mock data for NEXUS Commerce Checkout & QR Payment Flow
 */

export const DEFAULT_CHECKOUT_ITEMS = [
  {
    id: 'nx-prod-101',
    cartItemId: 'item-101',
    name: 'Leica M11 Rangefinder Camera',
    variant: 'Matte Black / Body Only',
    price: 8995.0,
    quantity: 1,
    image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80',
    sku: 'LCA-M11-BLK',
    condition: 'Brand New (Sealed)',
    sellerName: 'Leica Store Ginza'
  },
  {
    id: 'nx-prod-102',
    cartItemId: 'item-102',
    name: 'Meze Empyrean II Isodynamic Headphones',
    variant: 'Dark Mystery / Copper Cable',
    price: 2999.0,
    quantity: 1,
    image: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=600&q=80',
    sku: 'MZ-EMP2-COP',
    condition: 'Mint / Certified',
    sellerName: 'Audiophile Sanctuary'
  },
  {
    id: 'nx-prod-103',
    cartItemId: 'item-103',
    name: 'Eames Lounge Chair & Ottoman',
    variant: 'Santos Palisander / Black MCL',
    price: 5495.0,
    quantity: 1,
    image: 'https://images.unsplash.com/photo-1580481077195-c3a821a5060f?auto=format&fit=crop&w=600&q=80',
    sku: 'HM-EAMS-SAN',
    condition: 'Official Licensed Edition',
    sellerName: 'Modernist Gallery'
  }
];

export const MOCK_SAVED_ADDRESSES = [
  {
    id: 'addr-primary',
    tag: 'Primary Residence',
    fullName: 'Alexander Vance',
    phone: '+84 912 345 678',
    street: 'Villa 18, Riverside Residence, Nguyen Van Linh St.',
    ward: 'Tan Phong Ward',
    city: 'District 7, Ho Chi Minh City',
    country: 'Vietnam',
    isDefault: true
  },
  {
    id: 'addr-office',
    tag: 'NEXUS Labs HQ',
    fullName: 'Alexander Vance',
    phone: '+84 912 345 678',
    street: 'Level 24, Bitexco Financial Tower, 2 Hai Trieu St.',
    ward: 'Ben Nghe Ward',
    city: 'District 1, Ho Chi Minh City',
    country: 'Vietnam',
    isDefault: false
  }
];

export const DELIVERY_OPTIONS = [
  {
    id: 'standard',
    name: 'Standard Insured Delivery',
    estimate: '3–5 Business Days',
    price: 25000,
    carrier: 'GHTK Secure Logistics',
    description: 'Tracked ground transit with tamper-evident seal and full escrow coverage.'
  },
  {
    id: 'express',
    name: 'Priority White-Glove Direct',
    estimate: '1–2 Business Days',
    price: 65000,
    carrier: 'NEXUS Direct Courier',
    description: 'Armored direct vehicle dispatch with scheduled doorstep authentication inspection.'
  }
];

export const MOCK_BANK_DETAILS = {
  bankName: 'Techcombank',
  bankFullName: 'Ngân hàng TMCP Kỹ Thương Việt Nam',
  accountNumber: '19038472910028',
  accountHolder: 'NEXUS COMMERCE JSC',
  transferMemo: 'NEXUS ORD8829',
  qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=2|99|0912345678|NEXUS%20COMMERCE|nexus@nexus.vn|0|0|NEXUS%20ORD8829',
  branch: 'Saigon Corporate Banking Center'
};

export const MOCK_VOUCHERS = {
  NEXUS10: {
    code: 'NEXUS10',
    type: 'percentage',
    rate: 0.1,
    description: '10% Platinum Member Discount'
  },
  WELCOME: {
    code: 'WELCOME',
    type: 'fixed',
    amount: 150000.0,
    description: '150.000 đ First Order Welcome Credit'
  }
};

