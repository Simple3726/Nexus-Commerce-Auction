import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ErrorBoundary } from './ErrorBoundary';

function ProblemChild({ shouldThrow = true, message = 'Boom crash' }) {
  if (shouldThrow) {
    throw new Error(message);
  }
  return <div>Safe Child Rendered</div>;
}

describe('ErrorBoundary Component', () => {
  it('renders children normally when no error is thrown', () => {
    render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('Safe Child Rendered')).toBeInTheDocument();
  });

  it('catches render errors in page variant and recovers on clicking retry', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    function DynamicChild() {
      if (shouldThrow) {
        throw new Error('Lỗi kết nối dữ liệu');
      }
      return <div>Đã khôi phục giao diện</div>;
    }

    render(
      <ErrorBoundary variant="page">
        <DynamicChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('Đã xảy ra sự cố hiển thị')).toBeInTheDocument();
    expect(screen.getByText('Lỗi kết nối dữ liệu')).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(screen.getByText('Đã khôi phục giao diện')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('automatically resets error state when resetKey changes (SPA route transition)', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <ErrorBoundary variant="page" resetKey="/broken-route">
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Đã xảy ra sự cố hiển thị')).toBeInTheDocument();

    rerender(
      <ErrorBoundary variant="page" resetKey="/healthy-route">
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Safe Child Rendered')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('renders non-intrusive null fallback for widget variant so page never crashes', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <ErrorBoundary variant="widget">
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(container.firstChild).toBeNull();
    consoleSpy.mockRestore();
  });
});
