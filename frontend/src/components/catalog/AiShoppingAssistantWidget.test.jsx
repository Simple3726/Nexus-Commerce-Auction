import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  AiShoppingAssistantWidget,
  AI_POLICY_CONSENT_STORAGE_KEY,
} from './AiShoppingAssistantWidget';
import { CatalogHeader } from '../layout/CatalogHeader';
import * as catalogApi from '../../api/catalog';
import {
  saveRecentSearch,
  getUserInterestProfile,
  rankProductsByUserInterest,
} from '../../utils/recentSearchHistory';

describe('AiShoppingAssistantWidget & CatalogHeader Integration (Happy & Unhappy Cases)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    vi.clearAllMocks();
    window.history.pushState({}, '', '/');
  });

  it('requires user to verify and accept the AI data sharing policy (Platform & 3rd-party AI) before unlocking chat', async () => {
    render(
      <>
        <CatalogHeader />
        <AiShoppingAssistantWidget />
      </>,
    );

    const headerAiBtn = screen.getByTestId('header-ai-assistant-trigger');
    expect(headerAiBtn).toHaveAttribute('title', 'A.I Assistant');
    const floatingTrigger = screen.getByTestId('ai-assistant-floating-trigger');
    expect(floatingTrigger).toHaveAttribute('title', 'A.I Assistant');
    expect(screen.getByTestId('ai-assistant-hover-tooltip')).toHaveTextContent('A.I Assistant');
    fireEvent.click(headerAiBtn);
    expect(screen.getByText('Bạn muốn tìm kiếm gì...')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hỏi Trợ lý AI' }));

    await waitFor(() => {
      expect(screen.getByTestId('ai-shopping-assistant-dialog')).toBeInTheDocument();
      expect(screen.getByTestId('ai-policy-consent-gate')).toBeInTheDocument();
      expect(
        screen.getByText(/Xác nhận Chính sách Chia sẻ Dữ liệu Trợ lý A.I/i),
      ).toBeInTheDocument();
      expect(screen.getByText(/Chia sẻ với Nền tảng \(Platform\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Chia sẻ với Đối tác A.I Bên thứ 3/i)).toBeInTheDocument();
    });

    // Chat input must not be visible until consent is accepted
    expect(
      screen.queryByPlaceholderText(/Nhập món hàng hoặc nhu cầu/i),
    ).not.toBeInTheDocument();

    const acceptBtn = screen.getByTestId('ai-policy-accept-btn');
    expect(acceptBtn).toBeDisabled();

    // Check the consent checkbox and confirm
    const checkbox = screen.getByTestId('ai-policy-consent-checkbox');
    fireEvent.click(checkbox);
    expect(acceptBtn).not.toBeDisabled();

    fireEvent.click(acceptBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('ai-policy-consent-gate')).not.toBeInTheDocument();
      expect(screen.getByTestId('ai-policy-active-banner')).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/Nhập món hàng hoặc nhu cầu/i)).toBeInTheDocument();
    });

    const savedConsent = JSON.parse(
      window.localStorage.getItem(AI_POLICY_CONSENT_STORAGE_KEY) || '{}',
    );
    expect(savedConsent.accepted).toBe(true);
  });

  it('unhappy: declining the AI data sharing policy closes the assistant and never stores consent or sends API calls', async () => {
    const spyAssist = vi.spyOn(catalogApi, 'askAiShoppingAssistant');

    render(<AiShoppingAssistantWidget />);

    fireEvent.click(screen.getByTestId('ai-assistant-floating-trigger'));
    expect(screen.getByTestId('ai-policy-consent-gate')).toBeInTheDocument();

    // User clicks "Từ chối & Đóng"
    fireEvent.click(screen.getByTestId('ai-policy-decline-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('ai-shopping-assistant-dialog')).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(AI_POLICY_CONSENT_STORAGE_KEY)).toBeNull();
    expect(spyAssist).not.toHaveBeenCalled();
  });

  it('unhappy: revoking policy consent via "Chính sách" button locks the chat again and clears localStorage', async () => {
    render(<AiShoppingAssistantWidget />);

    fireEvent.click(screen.getByTestId('ai-assistant-floating-trigger'));
    fireEvent.click(screen.getByTestId('ai-policy-consent-checkbox'));
    fireEvent.click(screen.getByTestId('ai-policy-accept-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-policy-active-banner')).toBeInTheDocument();
    });

    // Click "Chính sách" to review/revoke consent
    fireEvent.click(screen.getByTestId('ai-policy-review-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-policy-consent-gate')).toBeInTheDocument();
      expect(
        screen.queryByPlaceholderText(/Nhập món hàng hoặc nhu cầu/i),
      ).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(AI_POLICY_CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('unhappy: when backend AI service throws an unexpected error, displays friendly Vietnamese error recovery message with retry chips', async () => {
    vi.spyOn(catalogApi, 'askAiShoppingAssistant').mockRejectedValueOnce(
      new Error('Simulated 503 Service Unavailable'),
    );

    render(<AiShoppingAssistantWidget />);

    fireEvent.click(screen.getByTestId('ai-assistant-floating-trigger'));
    fireEvent.click(screen.getByTestId('ai-policy-consent-checkbox'));
    fireEvent.click(screen.getByTestId('ai-policy-accept-btn'));

    const chatInput = await screen.findByPlaceholderText(/Nhập món hàng hoặc nhu cầu/i);
    fireEvent.change(chatInput, { target: { value: 'Tôi muốn mua laptop' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi tin nhắn cho Trợ lý AI/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Hiện tại Trợ lý AI đang bận, bạn vui lòng thử lại/i),
      ).toBeInTheDocument();
    });
  });

  it('asks clarifying questions for a broad query ("Tôi muốn mua laptop") after policy acceptance and pushes selected recommendation onto CatalogHeader search bar + navigates to /products', async () => {
    const spyAssist = vi.spyOn(catalogApi, 'askAiShoppingAssistant');

    spyAssist.mockResolvedValueOnce({
      action: 'ASK_CLARIFICATION',
      reply:
        'Bạn muốn mua **Laptop** phục vụ nhu cầu chính nào và ngân sách khoảng bao nhiêu để mình lọc đúng cấu hình nhất?',
      clarificationOptions: [
        'Laptop Gaming mạnh tầm 25 triệu',
        'Laptop văn phòng / học tập mỏng nhẹ dưới 15 triệu',
      ],
      requirementState: {
        productType: 'LAPTOP',
        categoryId: null,
        categoryName: 'Laptop & Máy tính xách tay',
        keywords: 'Laptop',
        useCases: [],
        minPrice: null,
        maxPrice: null,
        condition: null,
        brand: null,
        isAuction: null,
        performanceLevel: null,
      },
      searchQuery: null,
      suggestedQueries: [],
      products: [],
      relatedProducts: [],
      aiProvider: 'FALLBACK_RULE_ENGINE',
    });

    spyAssist.mockResolvedValueOnce({
      action: 'SEARCH_WITH_RANKING',
      reply:
        'Mình đã ghi nhận nhu cầu **Laptop** • mục đích: **Chơi game / Đồ họa GPU rời** • ngân sách: **tối đa 25 triệu**. Bấm vào gợi ý hoặc sản phẩm bên dưới để đưa thẳng lên thanh tìm kiếm nhé!',
      clarificationOptions: [],
      requirementState: {
        productType: 'LAPTOP',
        categoryId: null,
        categoryName: 'Laptop & Máy tính xách tay',
        keywords: 'Laptop Gaming',
        useCases: ['GAMING'],
        minPrice: null,
        maxPrice: 25000000,
        condition: null,
        brand: null,
        isAuction: null,
        performanceLevel: 'HIGH',
      },
      searchQuery: {
        q: 'laptop gaming',
        categoryId: null,
        minPrice: null,
        maxPrice: 25000000,
        condition: null,
        brand: null,
        isAuction: null,
        sort: 'relevance',
      },
      suggestedQueries: [
        {
          label: 'Laptop • Chơi game (tối đa 25 triệu)',
          query: 'laptop gaming',
          categoryId: null,
          minPrice: null,
          maxPrice: 25000000,
          condition: null,
          badge: '≤ 25 triệu',
        },
      ],
      products: [
        {
          id: '22222222-2222-2222-2222-222222222222',
          name: 'Laptop ASUS ROG Strix G16 RTX 4060',
          displayPrice: 24990000,
          condition: 'NEW',
          thumbnail: 'https://cdn.nexus.test/rog.jpg',
        },
      ],
      relatedProducts: [
        {
          id: '33333333-3333-3333-3333-333333333333',
          name: 'Laptop Acer Nitro 5 Tiger RTX 4050',
          displayPrice: 21990000,
          condition: 'NEW',
        },
      ],
      aiProvider: 'FALLBACK_RULE_ENGINE',
    });

    render(
      <>
        <CatalogHeader />
        <AiShoppingAssistantWidget />
      </>,
    );

    // Open via floating trigger button -> accept AI data sharing policy first
    fireEvent.click(screen.getByTestId('ai-assistant-floating-trigger'));
    fireEvent.click(screen.getByTestId('ai-policy-consent-checkbox'));
    fireEvent.click(screen.getByTestId('ai-policy-accept-btn'));

    const chatInput = await screen.findByPlaceholderText(/Nhập món hàng hoặc nhu cầu/i);
    fireEvent.change(chatInput, { target: { value: 'Tôi muốn mua laptop' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi tin nhắn cho Trợ lý AI/i }));

    // Step 1: Assistant asks clarification and displays quick reply chips
    await waitFor(() => {
      expect(spyAssist).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Tôi muốn mua laptop',
          policyAccepted: true,
        }),
      );
      expect(screen.getByText('Laptop Gaming mạnh tầm 25 triệu')).toBeInTheDocument();
    });

    // Step 2: User clicks clarification option chip
    fireEvent.click(screen.getByText('Laptop Gaming mạnh tầm 25 triệu'));

    await waitFor(() => {
      expect(screen.getByText('Laptop ASUS ROG Strix G16 RTX 4060')).toBeInTheDocument();
      expect(screen.getByText('Laptop • Chơi game (tối đa 25 triệu)')).toBeInTheDocument();
    });

    // Step 3: User clicks the matched product inside AI chatbox -> pushes query onto CatalogHeader search bar & navigates to /products
    const productBtn = screen.getByTestId(
      'ai-matched-product-22222222-2222-2222-2222-222222222222',
    );
    fireEvent.click(productBtn);

    const headerSearchInput = screen.getByPlaceholderText(/Tìm kiếm sản phẩm/i);
    await waitFor(() => {
      expect(headerSearchInput.value).toBe('Laptop ASUS ROG Strix G16 RTX 4060');
      expect(window.location.pathname).toBe('/products');
      expect(window.location.search).toContain('aiProductId=22222222-2222-2222-2222-222222222222');
    });

    // Step 4: Verify chat session is persisted in History panel & survives starting a new chat
    fireEvent.click(screen.getByTestId('ai-assistant-new-chat-btn'));
    fireEvent.click(screen.getByTestId('ai-assistant-history-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('ai-chat-history-panel')).toBeInTheDocument();
      expect(screen.getByText(/Laptop Gaming/i)).toBeInTheDocument();
    });
  });

  it('learns user preference profile when repeatedly searching for Laptop and ranks Laptop products to the top', () => {
    saveRecentSearch('Tôi muốn mua laptop');
    saveRecentSearch('Laptop Gaming ASUS');
    saveRecentSearch('Laptop ThinkPad lập trình');

    const profile = getUserInterestProfile();
    expect(profile.topDomain).toBe('LAPTOP');
    expect(profile.topQueryKeyword).toBe('Laptop');

    const mixedCatalog = [
      { id: '1', name: 'Áo Phông Ba Lỗ Nam', category: { name: 'Thời trang' }, displayPrice: 250000 },
      { id: '2', name: 'Đồng hồ Seiko 5 Automatic', category: { name: 'Đồng hồ' }, displayPrice: 4500000 },
      { id: '3', name: 'Laptop ASUS Vivobook 15 Core i5 RAM 16GB', category: { name: 'Laptop' }, displayPrice: 13990000 },
      { id: '4', name: 'MacBook Air M2 16GB', category: { name: 'Laptop' }, displayPrice: 22490000 },
    ];

    const ranked = rankProductsByUserInterest(mixedCatalog, profile);
    expect(ranked[0].name).toContain('Laptop ASUS Vivobook 15');
    expect(ranked[1].name).toContain('MacBook Air M2');
  });

  it('multi-turn refinement: updates active filter badge and swaps to OLED/2.8K/Retina models when user sends "tôi muốn màn hình đẹp", and preserves maxPrice on card click', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Offline local engine mode'));

    try {
      render(
        <>
          <CatalogHeader />
          <AiShoppingAssistantWidget />
        </>,
      );

      fireEvent.click(screen.getByTestId('ai-assistant-floating-trigger'));
      fireEvent.click(screen.getByTestId('ai-policy-consent-checkbox'));
      fireEvent.click(screen.getByTestId('ai-policy-accept-btn'));

      const chatInput = await screen.findByPlaceholderText(/Nhập món hàng hoặc nhu cầu/i);

      // Turn 1: Laptop Lập trình dưới 25 triệu -> returns Lenovo ThinkPad T14 Gen 4 initially
      fireEvent.change(chatInput, { target: { value: 'Laptop lập trình dưới 25 triệu' } });
      fireEvent.click(screen.getByRole('button', { name: /Gửi tin nhắn cho Trợ lý AI/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/Lenovo ThinkPad T14 Gen 4/i).length).toBeGreaterThan(0);
      });

      // Turn 2: User refines with "tôi muốn màn hình đẹp" -> must update filter badge AND recommend OLED 2.8K / Liquid Retina
      fireEvent.change(chatInput, { target: { value: 'tôi muốn màn hình đẹp' } });
      fireEvent.click(screen.getByRole('button', { name: /Gửi tin nhắn cho Trợ lý AI/i }));

      await waitFor(() => {
        expect(screen.getByTestId('ai-feature-badge-DISPLAY_QUALITY')).toHaveTextContent(
          'Màn hình đẹp',
        );
        expect(
          screen.getAllByText(/ASUS Zenbook 14 OLED UX3405 \/ Vivobook S 14 OLED/i).length,
        ).toBeGreaterThan(0);
        expect(screen.getAllByText(/Top 1 Màn 2.8K OLED 120Hz/i).length).toBeGreaterThan(0);
      });

      // Click the latest detailed recommendation card (index 0 of Turn 2's message) and verify maxPrice=25000000 is preserved in URL
      const detailedCards = screen.getAllByTestId('ai-detailed-recommendation-0');
      fireEvent.click(detailedCards[detailedCards.length - 1]);

      await waitFor(() => {
        expect(window.location.pathname).toBe('/products');
        expect(window.location.search).toContain('maxPrice=25000000');
        expect(window.location.search).toContain('ASUS+Zenbook+14+OLED');
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('multi-turn ambiguous follow-up & 401 token resilience: asks targeted clarification on unrecognized follow-up and retries guest mode on stale 401 token', async () => {
    const originalFetch = globalThis.fetch;

    try {
      // Part A: Verify 401 stale token retry in askAiShoppingAssistant
      window.sessionStorage.setItem('nexus_access_token', 'expired-stale-jwt-token');
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => ({ error: { message: '401 Unauthorized: JWT expired' } }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              action: 'SEARCH_WITH_RANKING',
              reply: 'Kết quả từ Backend sau khi tự động bỏ token cũ',
              clarificationOptions: [],
              requirementState: {
                productType: 'LAPTOP',
                keywords: 'Laptop Lập trình',
                useCases: ['CODING'],
                featurePreferences: ['DISPLAY_QUALITY'],
                maxPrice: 25000000,
              },
              detailedRecommendations: [],
              suggestedQueries: [],
              products: [],
              relatedProducts: [],
              aiProvider: 'GEMINI',
            },
          }),
        });

      const retryResult = await catalogApi.askAiShoppingAssistant({
        message: 'tôi muốn màn hình đẹp',
        history: [],
        requirementState: null,
        policyAccepted: true,
      });
      expect(retryResult.aiProvider).toBe('GEMINI');
      expect(retryResult.reply).toContain('Kết quả từ Backend sau khi tự động bỏ token cũ');
      expect(globalThis.fetch).toHaveBeenCalledTimes(2);

      // Part B: Verify unrecognized follow-up asks clarification instead of repeating stale output
      window.sessionStorage.clear();
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('Offline mode'));

      const turn1 = await catalogApi.askAiShoppingAssistant({
        message: 'Laptop lập trình dưới 25 triệu',
        history: [],
        requirementState: null,
        policyAccepted: true,
      });
      expect(turn1.action).toBe('SEARCH_WITH_RANKING');

      const turn2Ambiguous = await catalogApi.askAiShoppingAssistant({
        message: 'shop tư vấn thêm hậu mãi bảo hành sao nhỉ?',
        history: [
          { role: 'user', content: 'Laptop lập trình dưới 25 triệu' },
          { role: 'assistant', content: turn1.reply },
        ],
        requirementState: turn1.requirementState,
        policyAccepted: true,
      });
      expect(turn2Ambiguous.action).toBe('ASK_CLARIFICATION');
      expect(turn2Ambiguous.reply).toContain('shop tư vấn thêm hậu mãi bảo hành sao nhỉ?');
      expect(turn2Ambiguous.detailedRecommendations).toHaveLength(0);
      expect(turn2Ambiguous.clarificationOptions.length).toBeGreaterThanOrEqual(4);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
