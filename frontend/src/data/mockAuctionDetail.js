/**
 * Authentic Auction Detail Data for Nexus Live Auction Room (English)
 * High-end horology curation, realistic condition reports, and genuine auction house mechanics.
 */

export const mockAuctionDetail = {
  id: "7f000001-926d-1bf9-8192-6da5e82b0001",
  lotCode: "LOT #4092",
  title: "Aether Chrono-01 Flying Tourbillon (Prototype No. 1)",
  subtitle: "Single-Piece Prototype • Grade 5 Titanium • 60-Second Flying Tourbillon",
  category: "Haute Horology & Timepieces",
  status: "ACTIVE", // ACTIVE | EXTENDED | ENDED
  isLive: true,
  liveBiddersCount: 42,
  escrowStatus: "100% Escrow Protected",
  conditionSummary: "Condition: Unworn Prototype (Mint)",
  calibre: "Calibre AE-09 Hand-Wound (28,800 vph)",

  // Pricing & Bidding Rules (VND)
  startingPrice: 25000000,
  currentHighestBid: 31250000,
  minimumBidIncrement: 500000,
  estimateMin: 30000000,
  estimateMax: 45000000,
  reserveMet: true,
  currency: "VND",
  endsInSeconds: 342, // ~ 5 mins 42 secs
  antiSnipingThresholdSeconds: 60,
  antiSnipingExtensionSeconds: 120,

  // Media Gallery (Authentic high-res luxury horology photography)
  images: [
    {
      id: "img-hero",
      title: "Full Frontal Dial View",
      url: "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1400&q=85",
      tag: "Main Dial",
    },
    {
      id: "img-tourbillon",
      title: "60-Second Flying Tourbillon Escapement (Macro)",
      url: "https://images.unsplash.com/photo-1587836374828-4dbafa94cf0e?auto=format&fit=crop&w=1400&q=85",
      tag: "Tourbillon",
    },
    {
      id: "img-caseback",
      title: "Exhibition Sapphire Caseback & Skeletonized Rotor",
      url: "https://lh3.googleusercontent.com/aida-public/AB6AXuA4RwVMUofMqBIDZV4j6aDqgqFPeNAWPsd5G8pEvB22VA1bWEZSyXPrNHz1mkRfGlGGvgSdFVcHrLN2JxnXz3WT6_AdOV4kvINTFI_sE3HZQYztVMKfBXNbEChUeaTGPJqya7SO36GAOQnrUm5qd6j2135FzYaRZ7QQlzA-UjwM07ia3lXYB4j3P3zuK3j4G8rIPQVaZndlnMkENDkjj8FhZ8Q29Sf1Nj5l30pQnR0gvFvDSzOItG1j",
      tag: "Caseback",
    },
    {
      id: "img-clasp",
      title: "Grade 5 Titanium Deployant Clasp & Sailcloth Strap",
      url: "https://lh3.googleusercontent.com/aida-public/AB6AXuBomFYmQdS0x4egFSHPXCCzKln1vkAc870l4PEXr7IHbNzFoEFD5YkfghdhDrpi0y_He68sXRm_YoBfUl9-FLNI8WFB3RziwrtdaMpQQaqxyTWjniN5yFXMozUAADRPKd3XbgmBdksnp9QoHZ-3XWxWFRLqGsoFLobETRiExJDE-XklJ_JXNqEQfXEw3W4Tbe-UZKdlLiY5TPCAMGIPjRIjhxz3eRUUfMImcDuS586yz8O3b0OGVuHU",
      tag: "Titanium Clasp",
    },
    {
      id: "img-vault",
      title: "Collector Vault Presentation Case & Provenance Documents",
      url: "https://lh3.googleusercontent.com/aida-public/AB6AXuBiOpTJoe616Mv2O43IIa8jCeuBjbrIE8CIm3BaoW7gH6254O-63ZYWLnDG0V6sBvmVCaYb14GwSLGR7TLCWsk3wY7JY5hQrI8VG-TcMSriDR_w4vdKRpplje0v7ZMP3lydcq6bvDmfbsWqXIBQrfkJCuaRQSxyL6yCJ15dTN5NCAK0ls1Rw85_n6vLQxOC_xQcROJKBXP_pLDlvs3roneq4WqlkEVNBcxneKMN9KimaS8MhK7Z9_ul",
      tag: "Vault & Papers",
    },
  ],

  // Inspection Certificate
  certificate: {
    title: "Independent Horological Condition Report",
    certificateCode: "NX-HORO-4092B",
    statusBadge: "Inspection Passed",
    inspector: "Marcus Thorne",
    inspectorRole: "Lead Horologist • WOSTEP Swiss Certified",
    inspectionDate: "October 12, 2026",
    accuracy: "+2.4 sec/day",
    amplitude: "292° (Optimal Balance Amplitude)",
    waterResistanceTested: "10 ATM / 100 meters (Pressure Chamber Tested)",
    caseCondition: "Original factory condition, unpolished, zero dents",
  },

  // Verified Seller Profile
  seller: {
    id: "usr_chronos_guild",
    name: "Chronos Atelier Studio",
    badge: "Verified Independent Watchmaker",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
    verified: true,
    rating: 4.95,
    reviewCount: 142,
    location: "Geneva, Switzerland & Ho Chi Minh City",
    completedAuctions: 86,
    disputeRate: "0.0%",
    avgShippingHours: 24,
    shippingMethod: "Insured express courier via GHN / GHTK Dedicated",
  },

  // Detailed Specifications
  specifications: [
    { label: "Case Material", value: "Grade 5 Titanium (Satin-Brushed)" },
    { label: "Movement", value: "Calibre AE-09 Flying Tourbillon (60s)" },
    { label: "Power Reserve", value: "72 Hours (Twin-Barrel)" },
    { label: "Diameter & Thickness", value: "41.5 mm × 12.8 mm" },
    { label: "Water Resistance", value: "10 ATM (100 meters)" },
    { label: "Condition", value: "Mint 100% (Prototype 01/01)" },
  ],

  // Provenance & Chain of Custody
  provenance: [
    {
      period: "March 2024",
      detail: "Assembly and chronometric regulation completed at the Neuchâtel workshop, Switzerland.",
    },
    {
      period: "August 2024",
      detail: "Exhibited as centerpiece at the Independent Watchmaking Salon Tokyo.",
    },
    {
      period: "Current",
      detail: "Independently inspected and vaulted in NEXUS custody, ready for immediate dispatch upon sale.",
    },
  ],

  description:
    "The Aether Chrono-01 Flying Tourbillon is an exclusive single-piece prototype handcrafted by Chronos Atelier. Engineered with a lightweight Grade 5 Titanium chassis and a mesmerizing 60-second flying tourbillon cage at 6 o'clock, this timepiece achieves chronometer-grade precision with a 292° balance amplitude. Delivered with solid oak presentation box, provenance documentation, and a 5-year manufacture warranty.",

  // Real-Time Initial Bid Stream
  bids: [
    {
      id: "bid-01",
      bidderName: "vance_watch***",
      bidderLocation: "Hanoi",
      amount: 31250000,
      timestamp: "18s ago",
      isWinning: true,
      badge: "Winning",
    },
    {
      id: "bid-02",
      bidderName: "minh_collector***",
      bidderLocation: "Ho Chi Minh City",
      amount: 30500000,
      timestamp: "1m ago",
      isWinning: false,
      badge: "Outbid",
    },
    {
      id: "bid-03",
      bidderName: "tran_horology***",
      bidderLocation: "Da Nang",
      amount: 29500000,
      timestamp: "2m ago",
      isWinning: false,
      badge: "Outbid",
    },
    {
      id: "bid-04",
      bidderName: "le_chronos***",
      bidderLocation: "Hai Phong",
      amount: 28000000,
      timestamp: "4m ago",
      isWinning: false,
      badge: "Outbid",
    },
    {
      id: "bid-05",
      bidderName: "duc_nguyen***",
      bidderLocation: "Ho Chi Minh City",
      amount: 25000000,
      timestamp: "7m ago",
      isWinning: false,
      badge: "Starting Bid",
    },
  ],

  // Upcoming lots in the same auction session
  upcomingLots: [
    {
      id: "lot-4093",
      lotCode: "LOT #4093",
      title: "ErgoSplit Titanium Mechanical Board 75%",
      category: "Bespoke Keyboards & Peripherals",
      currentBid: 2890000,
      thumbnail: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=600&q=80",
      startsIn: "Up Next (after Lot #4092)",
    },
    {
      id: "lot-4094",
      lotCode: "LOT #4094",
      title: "Studio Reference Planar Magnetic Headphones",
      category: "Precision Audio & Studio Gear",
      currentBid: 6800000,
      thumbnail: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80",
      startsIn: "In 15 mins",
    },
    {
      id: "lot-4095",
      lotCode: "LOT #4095",
      title: "Geneva Vault 3-Piece Italian Leather Watch Roll",
      category: "Haute Horology & Timepieces",
      currentBid: 3600000,
      thumbnail: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80",
      startsIn: "In 30 mins",
    },
  ],
};
