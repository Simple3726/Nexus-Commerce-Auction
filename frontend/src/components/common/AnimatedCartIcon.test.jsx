import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { AnimatedCartIcon } from './AnimatedCartIcon';

describe('AnimatedCartIcon Component', () => {
  it('renders cart icon with plus symbol when isAdded is false', () => {
    render(<AnimatedCartIcon isAdded={false} />);

    const svg = screen.getByTestId('animated-cart-icon');
    expect(svg).toBeInTheDocument();

    const plusIcon = screen.getByTestId('cart-plus-icon');
    expect(plusIcon).toHaveClass('opacity-100');
    expect(plusIcon).not.toHaveClass('opacity-0');

    const tickIcon = screen.getByTestId('cart-tick-icon');
    expect(tickIcon).toHaveClass('opacity-0');
  });

  it('renders cart icon with animated tick symbol (✓) when isAdded is true', () => {
    render(<AnimatedCartIcon isAdded={true} />);

    const svg = screen.getByTestId('animated-cart-icon');
    expect(svg).toHaveClass('scale-105');

    const plusIcon = screen.getByTestId('cart-plus-icon');
    expect(plusIcon).toHaveClass('opacity-0');

    const tickIcon = screen.getByTestId('cart-tick-icon');
    expect(tickIcon).toHaveClass('opacity-100');
  });
});

