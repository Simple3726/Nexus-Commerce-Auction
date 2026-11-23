import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EmptyState } from './empty-state';

describe('EmptyState Component', () => {
  it('renders title, description, and triggers primary action callback', () => {
    const onAction = vi.fn();
    render(
      <EmptyState
        icon="inventory_2"
        title="Không tìm thấy sản phẩm phù hợp"
        description="Vui lòng thử từ khóa khác"
        actionLabel="Đặt lại bộ lọc"
        onAction={onAction}
      />
    );

    expect(screen.getByText('Không tìm thấy sản phẩm phù hợp')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng thử từ khóa khác')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại bộ lọc' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders anchor link when actionHref is provided without onAction', () => {
    render(
      <EmptyState
        variant="plain"
        icon="shopping_bag"
        title="Giỏ hàng trống"
        actionLabel="Khám phá sản phẩm"
        actionHref="/products"
      />
    );

    const link = screen.getByRole('link', { name: 'Khám phá sản phẩm' });
    expect(link).toHaveAttribute('href', '/products');
  });
});
