import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SellerAuctionsPage } from './SellerAuctionsPage'

describe('SellerAuctionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders auction management hub title and metric statistics', () => {
    render(<SellerAuctionsPage />)

    expect(screen.getByText('Auctions Management')).toBeInTheDocument()
    expect(screen.getByText('Total Auctions')).toBeInTheDocument()
    expect(screen.getAllByText('Live Now').length).toBeGreaterThan(0)
    expect(screen.getByText('Upcoming Lots')).toBeInTheDocument()
    expect(screen.getByText('Settled Lots')).toBeInTheDocument()
    expect(screen.getByText('Auction Volume')).toBeInTheDocument()
  })

  it('renders auctions table with mock luxury lots and bidders', () => {
    render(<SellerAuctionsPage />)

    expect(
      screen.getByText(/Rolex Submariner Date 126610LN/i)
    ).toBeInTheDocument()
    expect(screen.getByText('LOT #4412')).toBeInTheDocument()
    expect(
      screen.getByText(/Hermès Birkin 25 Togo Gold Hardware/i)
    ).toBeInTheDocument()
    expect(screen.getByText('LOT #4413')).toBeInTheDocument()
  })

  it('filters auctions by clicking status tabs', () => {
    render(<SellerAuctionsPage />)

    // Click on "Ended" tab
    const endedTab = screen.getByRole('button', { name: /Ended/i })
    fireEvent.click(endedTab)

    // Ended lots should be visible
    expect(screen.getByText('LOT #4410')).toBeInTheDocument()
    expect(
      screen.getByText(/KAWS OriginalFake 4FT Companion/i)
    ).toBeInTheDocument()

    // Live lots should not be visible
    expect(screen.queryByText('LOT #4412')).not.toBeInTheDocument()

    // Click on "Live Now" tab
    const liveTab = screen.getByRole('button', { name: /Live Now/i })
    fireEvent.click(liveTab)

    expect(screen.getByText('LOT #4412')).toBeInTheDocument()
    expect(screen.queryByText('LOT #4410')).not.toBeInTheDocument()
  })

  it('filters auctions using the search input', () => {
    render(<SellerAuctionsPage />)

    const searchInput = screen.getByPlaceholderText(
      /Search by lot number, title, SKU, or top bidder/i
    )

    // Search for "Birkin"
    fireEvent.change(searchInput, { target: { value: 'Birkin' } })

    expect(screen.getByText('LOT #4413')).toBeInTheDocument()
    expect(screen.queryByText('LOT #4412')).not.toBeInTheDocument()
  })

  it('opens and closes the slide-over bid history drawer', () => {
    render(<SellerAuctionsPage />)

    // Find and click "View Full Bidding Logs" button on first lot
    const viewBidsButtons = screen.getAllByRole('button', {
      name: /View Full Bidding Logs/i,
    })
    fireEvent.click(viewBidsButtons[0])

    // Drawer header and bid history should appear
    expect(screen.getByText(/Bid History Timeline/i)).toBeInTheDocument()
    expect(screen.getByText(/Escrow 100% Guaranteed/i)).toBeInTheDocument()

    // Close drawer
    const closeBtn = screen.getByTitle('Close Drawer')
    fireEvent.click(closeBtn)

    expect(screen.queryByText(/Bid History Timeline/i)).not.toBeInTheDocument()
  })

  it('opens Argon 4 AI Auction Advisor modal and applies recommendations', () => {
    render(<SellerAuctionsPage />)

    // Click "AI Auction Advisor" CTA button
    const aiButton = screen.getByRole('button', { name: /AI Auction Advisor/i })
    fireEvent.click(aiButton)

    // Argon 4 modal should be visible
    expect(
      screen.getByText('Argon 4 Deep Reasoning Model')
    ).toBeInTheDocument()
    expect(
      screen.getByText(/v4.2 Neural Auction Engine/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Argon 4 Reasoning Rationale & Audit Trail/i)
    ).toBeInTheDocument()

    // Click "Apply Recommendations to Auction"
    const applyButton = screen.getByRole('button', {
      name: /Apply Recommendations to Auction/i,
    })
    fireEvent.click(applyButton)

    // Create Auction modal should now be open
    expect(screen.getByText('Create New Auction Lot')).toBeInTheDocument()
  })

  it('opens Create Auction modal and submits a new lot', () => {
    render(<SellerAuctionsPage />)

    // Click "+ Create Auction" CTA
    const createBtn = screen.getByRole('button', { name: /\+ Create Auction/i })
    fireEvent.click(createBtn)

    expect(screen.getByText('Create New Auction Lot')).toBeInTheDocument()

    // Fill in lot title
    const titleInput = screen.getByPlaceholderText(
      /e.g. Rolex Submariner Date/i
    )
    fireEvent.change(titleInput, {
      target: { value: 'Audemars Piguet Royal Oak Double Balance Wheel' },
    })

    // Submit form
    const submitBtn = screen.getByRole('button', { name: /Launch Auction Lot/i })
    fireEvent.click(submitBtn)

    // Newly created lot should be visible in table
    expect(
      screen.getByText('Audemars Piguet Royal Oak Double Balance Wheel')
    ).toBeInTheDocument()
  })
})
