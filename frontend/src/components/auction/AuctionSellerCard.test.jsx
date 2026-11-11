import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as auctionApi from '../../api/auction';
import { AuctionSellerCard } from './AuctionSellerCard';

const seller = { name: 'NEXUS Official Store' };

async function openAndType(user, text) {
  await user.click(screen.getByRole('button', { name: /Hỏi chuyên gia về lô này/i }));
  await user.type(screen.getByLabelText(/Câu hỏi hoặc yêu cầu kiểm tra/i), text);
}

describe('AuctionSellerCard inquiry modal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sends the inquiry to the server and shows the success state', async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(auctionApi, 'submitAuctionInquiry')
      .mockResolvedValue({ success: true });

    render(<AuctionSellerCard seller={seller} auctionId="auc-1" />);
    await openAndType(user, 'Vỏ có trầy xước không?');
    await user.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(spy).toHaveBeenCalledWith('auc-1', 'Vỏ có trầy xước không?');
    expect(await screen.findByText('Đã gửi yêu cầu tư vấn')).toBeInTheDocument();
  });

  it('shows a sending state and prevents double submit', async () => {
    const user = userEvent.setup();
    let resolveSend;
    const spy = vi.spyOn(auctionApi, 'submitAuctionInquiry').mockImplementation(
      () => new Promise((resolve) => { resolveSend = resolve; })
    );

    render(<AuctionSellerCard seller={seller} auctionId="auc-1" />);
    await openAndType(user, 'Câu hỏi');
    await user.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    const sending = await screen.findByRole('button', { name: /Đang gửi/i });
    expect(sending).toBeDisabled();
    expect(spy).toHaveBeenCalledTimes(1);

    resolveSend({ success: true });
    await waitFor(() => expect(screen.getByText('Đã gửi yêu cầu tư vấn')).toBeInTheDocument());
  });

  it('shows the server error and keeps the typed text so the user can retry', async () => {
    const user = userEvent.setup();
    vi.spyOn(auctionApi, 'submitAuctionInquiry').mockRejectedValue({
      status: 500,
      message: 'Hệ thống bận',
    });

    render(<AuctionSellerCard seller={seller} auctionId="auc-1" />);
    await openAndType(user, 'Giữ nguyên nội dung');
    await user.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Hệ thống bận');
    expect(screen.getByLabelText(/Câu hỏi hoặc yêu cầu kiểm tra/i)).toHaveValue('Giữ nguyên nội dung');
    expect(screen.queryByText('Đã gửi yêu cầu tư vấn')).not.toBeInTheDocument();
  });

  it('asks the user to sign in on 401', async () => {
    const user = userEvent.setup();
    vi.spyOn(auctionApi, 'submitAuctionInquiry').mockRejectedValue({ status: 401, code: 'UNAUTHORIZED' });

    render(<AuctionSellerCard seller={seller} auctionId="auc-1" />);
    await openAndType(user, 'Xin chào');
    await user.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/đăng nhập/i);
  });
});

