import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useAsyncSubmit } from './useAsyncSubmit';
import { Button } from '../components/ui/button';

function TestSubmitForm({ onSubmitApi }) {
  const { isSubmitting, execute } = useAsyncSubmit(onSubmitApi);
  return (
    <Button
      type="button"
      loading={isSubmitting}
      loadingText="Đang xử lý..."
      onClick={() => execute('payload-1')}
    >
      Xác nhận đặt hàng
    </Button>
  );
}

describe('useAsyncSubmit & Button Double-Submit Guard', () => {
  it('blocks rapid synchronous double-clicks in the same tick and executes only once', async () => {
    let resolvePromise;
    const mockApi = vi.fn(
      () =>
        new Promise((resolve) => {
          resolvePromise = resolve;
        })
    );

    render(<TestSubmitForm onSubmitApi={mockApi} />);

    const btn = screen.getByRole('button', { name: /Xác nhận đặt hàng/i });

    // Fire 5 clicks synchronously in the exact same tick
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);

    expect(mockApi).toHaveBeenCalledTimes(1);
    expect(mockApi).toHaveBeenCalledWith('payload-1');

    await waitFor(() => {
      expect(btn).toBeDisabled();
      expect(screen.getByText('Đang xử lý...')).toBeInTheDocument();
    });

    resolvePromise('ok');

    await waitFor(() => {
      expect(btn).not.toBeDisabled();
      expect(screen.getByText('Xác nhận đặt hàng')).toBeInTheDocument();
    });
  });
});
