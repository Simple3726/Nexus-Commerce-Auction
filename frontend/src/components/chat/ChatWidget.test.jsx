import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatProvider, useChat } from '../../context/ChatContext';
import { ChatWidget } from './ChatWidget';
import { CHAT_CHANNEL_TYPES, resetMockChatStore } from '../../api/chat';

let mockAuthUser = { id: 'usr-current-buyer', fullName: 'Khánh Văn', role: 'BUYER' };

vi.mock('../../api/client', () => ({
  request: vi.fn().mockRejectedValue({ status: 404, message: 'Not Implemented Yet' }),
  getAccessToken: vi.fn(() => (mockAuthUser ? 'mock-token' : null)),
  getCookie: vi.fn(() => null),
}));

vi.mock('../../utils/auth', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAuthUser: vi.fn(() => mockAuthUser),
  };
});

function ChatTriggerHarness() {
  const { openInbox, openChat } = useChat();
  return (
    <div>
      <button type="button" onClick={() => openInbox({ role: 'BUYER' })}>
        Mở Hộp Thư
      </button>
      <button
        type="button"
        onClick={() =>
          openChat({
            channelType: CHAT_CHANNEL_TYPES.COMMERCE,
            sellerId: 'seller-nexus-audio',
            sellerName: 'Nexus Audio Lab',
            attachedItem: {
              itemType: 'PRODUCT',
              itemId: 'prod-kef-ls50',
              title: 'Loa KEF LS50 Wireless II',
              price: 49900000,
            },
          })
        }
      >
        Chat Sản Phẩm Mới
      </button>
    </div>
  );
}

describe('ChatWidget & ChatContext', () => {
  beforeEach(() => {
    mockAuthUser = { id: 'usr-current-buyer', fullName: 'Khánh Văn', role: 'BUYER' };
    resetMockChatStore();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('does not render or open chat when user is not logged in', async () => {
    mockAuthUser = null;
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));
    expect(screen.queryByTestId('nexus-chatbox-dialog')).not.toBeInTheDocument();
  });

  it('renders conversations, filters by Khiếu nại, and shows participants & shared items', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-dialog')).toBeInTheDocument();
      expect(screen.getAllByText('Nexus Audio Lab').length).toBeGreaterThan(0);
    });

    // Switch to Khiếu nại filter
    fireEvent.click(screen.getByRole('button', { name: 'Khiếu nại' }));
    await waitFor(() => {
      expect(screen.getByText('DSP-8821')).toBeInTheDocument();
    });

    // Click the complaint conversation
    fireEvent.click(screen.getByText('DSP-8821'));

    await waitFor(() => {
      expect(screen.getAllByText(/Khiếu nại DSP-8821/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Sản phẩm: Sony WH-1000XM5/i)).toBeInTheDocument();
    });

    // Open Participants panel
    fireEvent.click(screen.getByRole('button', { name: /Thành viên/i }));
    expect(screen.getByText('Moderator Elena (Khiếu nại)')).toBeInTheDocument();
    expect(screen.getByText('Quản trị viên')).toBeInTheDocument();

    // Open Shared Items panel
    fireEvent.click(screen.getByRole('button', { name: /SP đã gửi/i }));
    expect(screen.getByText(/Sản phẩm \/ Đấu giá đã gửi trong đoạn chat/i)).toBeInTheDocument();
  });

  it('opens chat from a product with pending draft card and sends message with product attached', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Chat Sản Phẩm Mới'));

    await waitFor(() => {
      expect(screen.getByText('Loa KEF LS50 Wireless II')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    fireEvent.change(input, { target: { value: 'Loa này có sẵn hàng tại HCM không shop?' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() => {
      expect(
        screen.getAllByText('Loa này có sẵn hàng tại HCM không shop?').length
      ).toBeGreaterThan(0);
    });
  });

  it('collapses to compact overlapping avatar pill (no orange header), expands full list on hover, and opens conversation on click', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-dialog')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' }));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-minimized-avatars')).toBeInTheDocument();
      expect(screen.queryByText('Tin nhắn & Trao đổi NEXUS')).not.toBeInTheDocument();
    });

    // Hovering expands the full horizontal scrollable list
    fireEvent.mouseEnter(screen.getByTestId('nexus-chatbox-dialog'));

    await waitFor(() => {
      expect(screen.getByTitle('Horizon Horology')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Horizon Horology'));

    await waitFor(() => {
      expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    // Clicking outside collapses the chatbox
    fireEvent.mouseDown(document.body);

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-minimized-avatars')).toBeInTheDocument();
    });
  });

  it('renders chat icon at bottom-right initially without avatars, and loads conversations upon clicking icon', async () => {
    sessionStorage.clear();
    render(
      <ChatProvider>
        <ChatWidget />
      </ChatProvider>
    );

    // Initially when logged in but not chatted yet: only the chat icon is shown
    const triggerBtn = screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' });
    expect(triggerBtn).toBeInTheDocument();
    expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();

    // Clicking the chat icon opens chat and loads conversations
    fireEvent.click(triggerBtn);

    await waitFor(() => {
      expect(screen.getByText('Tin nhắn & Trao đổi NEXUS')).toBeInTheDocument();
      expect(screen.getByText('Chọn một cuộc trò chuyện để bắt đầu')).toBeInTheDocument();
    });

    // Select a conversation from the list
    fireEvent.click(screen.getByText('Horizon Horology'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    // Send a message or chat
    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    fireEvent.change(input, { target: { value: 'Xin chào shop!' } });
    fireEvent.submit(input.closest('form'));

    // Collapse chat
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' }));

    // Now the avatar dock has replaced the round chat icon at bottom-right
    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-minimized-avatars')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).not.toBeInTheDocument();
    });
  });
});
