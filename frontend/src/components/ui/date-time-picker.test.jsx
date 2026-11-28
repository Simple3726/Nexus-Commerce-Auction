import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DateTimePicker } from './date-time-picker';

describe('NEXUS DateTimePicker Component', () => {
  it('renders formatted Vietnamese date/time and associates with label', () => {
    render(
      <div>
        <label htmlFor="test-start-time">Thời gian bắt đầu</label>
        <DateTimePicker
          id="test-start-time"
          value="2026-11-20T15:47"
          onChange={vi.fn()}
        />
      </div>
    );

    const trigger = screen.getByLabelText('Thời gian bắt đầu');
    expect(trigger).toHaveTextContent('20/11/2026');
    expect(trigger).toHaveTextContent('15:47');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens custom popover, updates date/hour/minute, and emits YYYY-MM-DDTHH:mm', () => {
    const handleChange = vi.fn();
    render(
      <DateTimePicker
        id="picker-edit"
        ariaLabel="Chọn thời gian"
        value="2026-11-20T15:47"
        onChange={handleChange}
      />
    );

    const trigger = document.getElementById('picker-edit');
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Chọn thời gian' })).toBeInTheDocument();
    expect(screen.getByText('Tháng 11, 2026')).toBeInTheDocument();

    // Select day 25
    fireEvent.click(screen.getByRole('button', { name: '25/11/2026' }));
    expect(handleChange).toHaveBeenLastCalledWith('2026-11-25T15:47');

    // Select hour 09
    const hourListbox = screen.getByRole('listbox', { name: 'Chọn giờ' });
    const hour09 = Array.from(hourListbox.querySelectorAll('button')).find(
      (btn) => btn.textContent === '09'
    );
    fireEvent.click(hour09);
    expect(handleChange).toHaveBeenLastCalledWith('2026-11-20T09:47');

    // Select minute 30
    const minuteListbox = screen.getByRole('listbox', { name: 'Chọn phút' });
    const min30 = Array.from(minuteListbox.querySelectorAll('button')).find(
      (btn) => btn.textContent === '30'
    );
    fireEvent.click(min30);
    expect(handleChange).toHaveBeenLastCalledWith('2026-11-20T15:30');
  });

  it('disables dates earlier than min, triggers preset, and closes on Escape', () => {
    const handleChange = vi.fn();
    render(
      <DateTimePicker
        id="picker-min"
        ariaLabel="Chọn kết thúc"
        value="2026-11-21T10:00"
        min="2026-11-20T08:00"
        onChange={handleChange}
        presets={[
          { label: '+24 giờ', getValue: () => '2026-11-22T10:00' },
        ]}
      />
    );

    fireEvent.click(document.getElementById('picker-min'));

    const disabledDay = screen.getByRole('button', { name: '19/11/2026' });
    expect(disabledDay).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '+24 giờ' }));
    expect(handleChange).toHaveBeenCalledWith('2026-11-22T10:00');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Chọn kết thúc' })).not.toBeInTheDocument();
  });
});
