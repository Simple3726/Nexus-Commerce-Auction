import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  Skeleton,
  ProductCardSkeleton,
  TableRowsSkeleton,
  CardListSkeleton,
} from './skeleton';

describe('Skeleton Primitives', () => {
  it('renders base Skeleton with pulse animation class', () => {
    const { container } = render(<Skeleton className="h-6 w-32" />);
    const el = container.querySelector('[data-slot="skeleton"]');
    expect(el).toBeInTheDocument();
    expect(el).toHaveClass('animate-pulse');
  });

  it('renders ProductCardSkeleton with specified card count', () => {
    render(<ProductCardSkeleton count={4} />);
    const grid = screen.getByRole('status', { name: /Đang tải danh sách sản phẩm/i });
    expect(grid).toBeInTheDocument();
    expect(grid.children).toHaveLength(4);
  });

  it('renders TableRowsSkeleton and CardListSkeleton cleanly', () => {
    render(
      <>
        <TableRowsSkeleton rows={3} columns={4} />
        <CardListSkeleton count={2} />
      </>
    );
    expect(screen.getByRole('status', { name: /Đang tải dữ liệu bảng/i }).children).toHaveLength(3);
    expect(screen.getByRole('status', { name: /Đang tải danh sách/i }).children).toHaveLength(2);
  });
});
