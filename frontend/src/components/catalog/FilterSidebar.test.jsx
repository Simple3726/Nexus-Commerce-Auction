import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FilterSidebar } from './FilterSidebar';
import { PRICE_PRESETS } from './filterConstants';

describe('FilterSidebar Component - Price Range Features', () => {
  it('renders all quick price range preset options', () => {
    render(
      <FilterSidebar
        minPrice=""
        maxPrice=""
        onPriceChange={vi.fn()}
        onApplyPrice={vi.fn()}
      />
    );

    PRICE_PRESETS.forEach((preset) => {
      expect(screen.getByRole('button', { name: preset.label })).toBeInTheDocument();
    });
    expect(screen.getByText(/Hoặc tự nhập giá/i)).toBeInTheDocument();
  });

  it('formats manually typed price with thousand separator dots in real-time', () => {
    const onPriceChange = vi.fn();
    render(
      <FilterSidebar
        minPrice=""
        maxPrice=""
        onPriceChange={onPriceChange}
        onApplyPrice={vi.fn()}
      />
    );

    const inputs = screen.getAllByRole('textbox');
    const minInput = inputs[0]; // GIÁ TỪ
    const maxInput = inputs[1]; // GIÁ ĐẾN

    // Type 500000 into max price
    fireEvent.change(maxInput, { target: { value: '500000' } });
    expect(onPriceChange).toHaveBeenCalledWith('max', '500.000');

    // Type 10000000 into min price
    fireEvent.change(minInput, { target: { value: '10000000' } });
    expect(onPriceChange).toHaveBeenCalledWith('min', '10.000.000');
  });

  it('displays formatted values with dots when minPrice and maxPrice are passed as numbers or raw strings', () => {
    render(
      <FilterSidebar
        minPrice={1000000}
        maxPrice={5000000}
        onPriceChange={vi.fn()}
        onApplyPrice={vi.fn()}
      />
    );

    const inputs = screen.getAllByRole('textbox');
    expect(inputs[0]).toHaveValue('1.000.000');
    expect(inputs[1]).toHaveValue('5.000.000');
  });

  it('highlights matching preset button and handles preset clicks', () => {
    const onSelectPricePreset = vi.fn();
    const onPriceChange = vi.fn();
    const { rerender } = render(
      <FilterSidebar
        minPrice=""
        maxPrice=""
        onPriceChange={onPriceChange}
        onSelectPricePreset={onSelectPricePreset}
      />
    );

    // Click '1 - 3 triệu'
    const presetBtn = screen.getByRole('button', { name: '1 - 3 triệu' });
    fireEvent.click(presetBtn);

    expect(onPriceChange).toHaveBeenCalledWith('min', '1.000.000');
    expect(onPriceChange).toHaveBeenCalledWith('max', '3.000.000');
    expect(onSelectPricePreset).toHaveBeenCalledWith(1000000, 3000000);

    // Rerender with active preset values
    rerender(
      <FilterSidebar
        minPrice="1.000.000"
        maxPrice="3.000.000"
        onPriceChange={onPriceChange}
        onSelectPricePreset={onSelectPricePreset}
      />
    );

    // Preset button should have active class styling
    const activeBtn = screen.getByRole('button', { name: '1 - 3 triệu' });
    expect(activeBtn.className).toContain('text-[#E46E2E]');
  });

  it('toggles off active preset when clicked again', () => {
    const onSelectPricePreset = vi.fn();
    const onPriceChange = vi.fn();

    render(
      <FilterSidebar
        minPrice="1.000.000"
        maxPrice="3.000.000"
        onPriceChange={onPriceChange}
        onSelectPricePreset={onSelectPricePreset}
      />
    );

    const activeBtn = screen.getByRole('button', { name: '1 - 3 triệu' });
    fireEvent.click(activeBtn);

    expect(onPriceChange).toHaveBeenCalledWith('min', '');
    expect(onPriceChange).toHaveBeenCalledWith('max', '');
    expect(onSelectPricePreset).toHaveBeenCalledWith(null, null);
  });

  it('shows warning when GIÁ TỪ is greater than GIÁ ĐẾN', () => {
    render(
      <FilterSidebar
        minPrice="10.000.000"
        maxPrice="2.000.000"
        onPriceChange={vi.fn()}
        onApplyPrice={vi.fn()}
      />
    );

    expect(screen.getByText(/Giá từ không được lớn hơn giá đến/i)).toBeInTheDocument();
    const applyBtn = screen.getByRole('button', { name: /Áp dụng khoảng giá/i });
    expect(applyBtn).toBeDisabled();
  });

  it('renders categories skeleton or list cleanly under Danh mục header', () => {
    render(
      <FilterSidebar
        categories={[]}
        minPrice=""
        maxPrice=""
        onPriceChange={vi.fn()}
        onApplyPrice={vi.fn()}
      />
    );

    expect(screen.getByText('Danh mục')).toBeInTheDocument();
  });
});
