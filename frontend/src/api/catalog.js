import { request } from './client';

export const MOCK_PRODUCT_LIST = {
  success: true,
  message: "Request processed successfully",
  data: {
    items: [
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0001",
        name: "Vintage Chrono Mechanical Watch 1970s",
        description: "Classic collector mechanical chronograph in pristine working condition.",
        display_price: 3500000,
        currency: "VND",
        condition: "USED",
        status: "ACTIVE",
        is_auction_enabled: true,
        thumbnail: "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_01", name: "Haute Horology & Timepieces" },
        seller_id: "usr_01",
        variant_count: 1,
        default_variant_id: "var_01",
        original_price: 4200000,
        rating: 4.9,
        review_count: 18
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0002",
        name: "ErgoSplit Titanium Mechanical Board 75%",
        description: "Gasket mount, hand-lubed linear switches, doubleshot PBT keycaps.",
        display_price: 2890000,
        currency: "VND",
        condition: "NEW",
        status: "ACTIVE",
        is_auction_enabled: false,
        thumbnail: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_02", name: "Bespoke Keyboards & Peripherals" },
        seller_id: "usr_02",
        variant_count: 2,
        default_variant_id: null,
        original_price: null,
        rating: 5.0,
        review_count: 32
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0003",
        name: "Studio Reference Planar Magnetic Headphones (Gen-2)",
        description: "Expansive holographic soundstage with ultra-low distortion planar drivers.",
        display_price: 6800000,
        currency: "VND",
        condition: "LIKE_NEW",
        status: "ACTIVE",
        is_auction_enabled: true,
        thumbnail: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_03", name: "Precision Audio & Studio Gear" },
        seller_id: "usr_01",
        variant_count: 1,
        default_variant_id: "var_03",
        original_price: 7500000,
        rating: 4.8,
        review_count: 14
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0004",
        name: "ColorPro 32\" 4K OLED Studio Reference Monitor",
        description: "Professional studio color grading monitor with ultra-thin bezel and anti-glare panel.",
        display_price: 28500000,
        currency: "VND",
        condition: "NEW",
        status: "ACTIVE",
        is_auction_enabled: false,
        thumbnail: "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_04", name: "Visual Engineering & Optics" },
        seller_id: "usr_03",
        variant_count: 1,
        default_variant_id: "var_04",
        original_price: 31000000,
        rating: 4.8,
        review_count: 62
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0005",
        name: "Chrono-Lock Titanium RFID Cardholder Wallet",
        description: "CNC milled Grade 5 titanium, RFID shielding, tactile quick-eject lever.",
        display_price: 2750000,
        currency: "VND",
        condition: "NEW",
        status: "ACTIVE",
        is_auction_enabled: false,
        thumbnail: "https://images.unsplash.com/photo-1627123424574-724758594e93?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_05", name: "Industrial Artifacts & EDC" },
        seller_id: "usr_04",
        variant_count: 1,
        default_variant_id: "var_05",
        original_price: null,
        rating: 4.7,
        review_count: 210
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0006",
        name: "Master Horology Screwdriver & Watchmaker Suite",
        description: "Hardened anti-magnetic stainless steel with knurled grip in Italian leather roll.",
        display_price: 2980000,
        currency: "VND",
        condition: "NEW",
        status: "ACTIVE",
        is_auction_enabled: false,
        thumbnail: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_01", name: "Haute Horology & Timepieces" },
        seller_id: "usr_01",
        variant_count: 1,
        default_variant_id: "var_06",
        original_price: null,
        rating: 4.9,
        review_count: 95
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0007",
        name: "Apex Hex Macropad (Solid Brass Edition)",
        description: "Solid brass unibody chassis, metallic rotary encoder, tactile mechanical switches.",
        display_price: 4500000,
        currency: "VND",
        condition: "LIKE_NEW",
        status: "ACTIVE",
        is_auction_enabled: true,
        thumbnail: "https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_02", name: "Bespoke Keyboards & Peripherals" },
        seller_id: "usr_02",
        variant_count: 1,
        default_variant_id: "var_07",
        original_price: 4900000,
        rating: 4.8,
        review_count: 112
      },
      {
        id: "7f000001-926d-1bf9-8192-6da5e82b0008",
        name: "Geneva Vault 3-Piece Italian Leather Watch Roll",
        description: "Full-grain Tuscan vegetable-tanned leather with soft microfiber velvet interior.",
        display_price: 3600000,
        currency: "VND",
        condition: "NEW",
        status: "ACTIVE",
        is_auction_enabled: false,
        thumbnail: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=600&q=80",
        category: { id: "cat_01", name: "Haute Horology & Timepieces" },
        seller_id: "usr_01",
        variant_count: 1,
        default_variant_id: "var_08",
        original_price: 4100000,
        rating: 4.9,
        review_count: 76
      }
    ],
    pagination: {
      page: 1,
      limit: 12,
      total: 8,
      total_pages: 1
    }
  }
};

const USE_MOCK = true; // Switch to false when connecting to the real Backend API

// Standard helper request call:
export const getProducts = async (params = {}) => {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return MOCK_PRODUCT_LIST;
  }

  // Requests catalog endpoint with standardized options
  const response = await request('/api/v1/products', {
    method: 'GET',
    params: {
      page: params.page || 1,
      limit: params.limit || 20,
      sort: params.sort || 'newest',
    },
  });
  return response.data || response;
};