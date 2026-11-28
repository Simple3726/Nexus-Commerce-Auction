import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Select } from './select';

describe('Shadcn Select Component', () => {
  const sampleOptions = [
    { value: '01', label: 'Thành phố Hà Nội' },
    { value: '48', label: 'Thành phố Đà Nẵng' },
    { value: '79', label: 'Thành phố Hồ Chí Minh' },
  ];

  it('opens custom popover dropdown on trigger click and selects an option', () => {
    const handleChange = vi.fn();
    render(
      <Select
        id="province-test"
        name="province"
        ariaLabel="Chọn tỉnh thành"
        value=""
        onChange={handleChange}
        placeholder="-- Chọn Tỉnh / Thành phố --"
        options={sampleOptions}
        searchable={true}
      />
    );

    const trigger = document.querySelector('[data-slot="select-trigger"]');
    expect(trigger).toBeTruthy();
    expect(trigger).toHaveTextContent('-- Chọn Tỉnh / Thành phố --');

    fireEvent.click(trigger);

    const content = document.querySelector('[data-slot="select-content"]');
    expect(content).toBeTruthy();

    const searchInput = screen.getByPlaceholderText(/Tìm kiếm nhanh/i);
    fireEvent.change(searchInput, { target: { value: 'ho chi minh' } });

    const optionItem = document.querySelector('[data-slot="select-item"]');
    expect(optionItem).toHaveTextContent('Thành phố Hồ Chí Minh');

    fireEvent.click(optionItem);

    expect(handleChange).toHaveBeenCalledWith(
      expect.objectContaining({
        target: expect.objectContaining({
          name: 'province',
          value: '79',
        }),
      })
    );
  });

  it('renders option badges and closes on Escape key', () => {
    render(
      <Select
        value="VCB"
        onChange={vi.fn()}
        options={[
          { value: 'VCB', badge: 'VCB', label: 'Vietcombank' },
          { value: 'TCB', badge: 'TCB', label: 'Techcombank' },
        ]}
      />
    );

    const trigger = document.querySelector('[data-slot="select-trigger"]');
    expect(trigger).toHaveTextContent('VCB');
    expect(trigger).toHaveTextContent('Vietcombank');

    fireEvent.click(trigger);
    expect(document.querySelector('[data-slot="select-content"]')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('[data-slot="select-content"]')).toBeNull();
  });

  it('respects explicit custom width classes without forcing conflicting w-full', () => {
    const { rerender } = render(
      <Select value="PUBLIC" onChange={vi.fn()} options={sampleOptions} />
    );
    expect(document.querySelector('[data-slot="select"]')).toHaveClass('w-full');

    rerender(
      <Select
        value="PUBLIC"
        onChange={vi.fn()}
        className="w-[205px] shrink-0"
        options={sampleOptions}
      />
    );
    const root = document.querySelector('[data-slot="select"]');
    expect(root).toHaveClass('w-[205px]');
    expect(root).not.toHaveClass('w-full');
  });
});

