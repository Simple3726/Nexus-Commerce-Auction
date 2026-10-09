import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import TextField from './TextField'

describe('TextField component', () => {
  it('renders label and input correctly', () => {
    render(<TextField id="email" label="Email Address" placeholder="Enter email" />)

    expect(screen.getByLabelText('Email Address')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Enter email')).toBeInTheDocument()
  })

  it('handles user typing and triggers onChange', async () => {
    const handleChange = vi.fn()
    const user = userEvent.setup()

    render(
      <TextField
        id="username"
        label="Username"
        placeholder="Username"
        onChange={handleChange}
      />
    )

    const input = screen.getByRole('textbox')
    await user.type(input, 'testuser')

    expect(handleChange).toHaveBeenCalledTimes(8)
    expect(input).toHaveValue('testuser')
  })
})
