import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { FormField, FormInput, FormSelect, FormTextarea } from './index'

describe('Form UI Elements', () => {
  it('renders FormField with label, required asterisk, and children', () => {
    render(
      <FormField label="Product Title" required helperText="Enter a descriptive title">
        <FormInput placeholder="e.g. Mechanical Keyboard" />
      </FormField>
    )

    expect(screen.getByText('Product Title')).toBeInTheDocument()
    expect(screen.getByText('*')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('e.g. Mechanical Keyboard')).toBeInTheDocument()
    expect(screen.getByText('Enter a descriptive title')).toBeInTheDocument()
  })

  it('renders FormErrorMessage and highlights input error border', () => {
    render(
      <FormField label="Price" error="Price must be greater than 0">
        <FormInput error="Price must be greater than 0" />
      </FormField>
    )

    expect(screen.getByText('Price must be greater than 0')).toBeInTheDocument()
    const input = screen.getByRole('textbox')
    expect(input).toHaveAttribute('aria-invalid', 'true')
  })

  it('renders FormSelect with options', () => {
    const options = [
      { value: 'NEW', label: 'Brand New' },
      { value: 'USED', label: 'Pre-Owned' },
    ]
    render(
      <FormField label="Condition">
        <FormSelect options={options} defaultValue="NEW" />
      </FormField>
    )

    expect(screen.getByText('Condition')).toBeInTheDocument()
    expect(screen.getByRole('combobox')).toBeInTheDocument()
    expect(screen.getByText('Brand New')).toBeInTheDocument()
    expect(screen.getByText('Pre-Owned')).toBeInTheDocument()
  })

  it('renders FormTextarea with character count', () => {
    render(
      <FormField label="Description">
        <FormTextarea maxLength={100} showCount defaultValue="Hello Nexus" />
      </FormField>
    )

    expect(screen.getByText('Description')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Hello Nexus')).toBeInTheDocument()
    expect(screen.getByText('11 / 100')).toBeInTheDocument()
  })
})
