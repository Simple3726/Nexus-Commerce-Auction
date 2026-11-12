import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OrdersFilterToolbar } from './OrdersFilterToolbar';

describe('OrdersFilterToolbar Component', () => {
  it('renders all filter controls and placeholders in Vietnamese', () => {
    render(
      <OrdersFilterToolbar
        searchTerm=""
        onSearchChange={vi.fn()}
        statusFilter="all"
        onStatusChange={vi.fn()}
        timeframeFilter="all"
        onTimeframeChange={vi.fn()}
        sortFilter="recent"
        onSortChange={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );

    // Search input with Vietnamese placeholder
    expect(
      screen.getByPlaceholderText('Tìm kiếm theo mã đơn, mã lô hoặc tên sản phẩm...')
    ).toBeInTheDocument();

    // Dropdown labels in Vietnamese
    expect(screen.getByText('Trạng thái:')).toBeInTheDocument();
    expect(screen.getByText('Thời gian:')).toBeInTheDocument();
    expect(screen.getByText('Sắp xếp:')).toBeInTheDocument();

    // Verify select options in Vietnamese
    expect(screen.getByRole('option', { name: 'Tất cả trạng thái' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Đang vận chuyển' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Đã giao hàng' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Tất cả thời gian' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '30 ngày gần nhất' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mới nhất trước' })).toBeInTheDocument();
  });

  it('does NOT render any hardcoded filters on default initial state', () => {
    render(
      <OrdersFilterToolbar
        searchTerm=""
        onSearchChange={vi.fn()}
        statusFilter="all"
        onStatusChange={vi.fn()}
        timeframeFilter="all"
        onTimeframeChange={vi.fn()}
        sortFilter="recent"
        onSortChange={vi.fn()}
        onResetFilters={vi.fn()}
      />
    );

    // Scope chip was hardcoded and un-resettable; it must not exist anymore
    expect(screen.queryByText(/Scope:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Auctions & Store Purchases/i)).not.toBeInTheDocument();

    // Timeframe must not be hardcoded when set to 'all'
    expect(screen.queryByText('Bộ lọc đang áp dụng:')).not.toBeInTheDocument();
  });

  it('renders active filter chips and handles individual removal & reset in Vietnamese', () => {
    const handleSearchChange = vi.fn();
    const handleStatusChange = vi.fn();
    const handleTimeframeChange = vi.fn();
    const handleResetFilters = vi.fn();

    render(
      <OrdersFilterToolbar
        searchTerm="Rolex"
        onSearchChange={handleSearchChange}
        statusFilter="in_transit"
        onStatusChange={handleStatusChange}
        timeframeFilter="30_days"
        onTimeframeChange={handleTimeframeChange}
        sortFilter="recent"
        onSortChange={vi.fn()}
        onResetFilters={handleResetFilters}
      />
    );

    // Header for active filter chips
    expect(screen.getByText('Bộ lọc đang áp dụng:')).toBeInTheDocument();

    // Vietnamese active chips
    expect(screen.getAllByText(/Thời gian:/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('30 ngày gần nhất').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/Trạng thái:/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Đang vận chuyển').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Rolex/)).toBeInTheDocument();

    // Dismiss timeframe filter -> resets to 'all'
    const resetTimeframeBtn = screen.getByTitle('Bỏ lọc thời gian');
    fireEvent.click(resetTimeframeBtn);
    expect(handleTimeframeChange).toHaveBeenCalledWith('all');

    // Dismiss status filter -> resets to 'all'
    const resetStatusBtn = screen.getByTitle('Bỏ lọc trạng thái');
    fireEvent.click(resetStatusBtn);
    expect(handleStatusChange).toHaveBeenCalledWith('all');

    // Dismiss search filter -> resets to empty
    const resetSearchBtn = screen.getByTitle('Xóa từ khóa tìm kiếm');
    fireEvent.click(resetSearchBtn);
    expect(handleSearchChange).toHaveBeenCalledWith('');

    // Click "Đặt lại tất cả bộ lọc"
    const resetAllBtn = screen.getByRole('button', { name: 'Đặt lại tất cả bộ lọc' });
    fireEvent.click(resetAllBtn);
    expect(handleResetFilters).toHaveBeenCalledTimes(1);
  });
});
