import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { FeedbackProvider, useFeedback } from './FeedbackContext'

function TestFeedbackConsumer() {
  const { toast, confirm, prompt, alert } = useFeedback()

  return (
    <div>
      <button onClick={() => toast.success('Saved successfully!')}>Trigger Toast</button>
      <button
        onClick={async () => {
          const ok = await confirm({
            title: 'Delete Item?',
            message: 'Are you sure?',
            variant: 'danger',
          })
          if (ok) toast.info('Confirmed deletion')
        }}
      >
        Trigger Confirm
      </button>
      <button
        onClick={async () => {
          const val = await prompt({
            title: 'Enter Reason',
            defaultValue: 'Default note',
          })
          if (val) toast.info(`Reason: ${val}`)
        }}
      >
        Trigger Prompt
      </button>
      <button
        onClick={async () => {
          await alert({ title: 'Attention', message: 'Read this notice' })
        }}
      >
        Trigger Alert
      </button>
    </div>
  )
}

describe('FeedbackContext & Provider', () => {
  it('renders children and displays toast message when triggered', async () => {
    render(
      <FeedbackProvider>
        <TestFeedbackConsumer />
      </FeedbackProvider>
    )

    fireEvent.click(screen.getByText('Trigger Toast'))
    expect(await screen.findByText('Saved successfully!')).toBeInTheDocument()
  })

  it('opens confirm dialog and handles confirmation', async () => {
    render(
      <FeedbackProvider>
        <TestFeedbackConsumer />
      </FeedbackProvider>
    )

    fireEvent.click(screen.getByText('Trigger Confirm'))
    expect(screen.getByText('Delete Item?')).toBeInTheDocument()
    expect(screen.getByText('Are you sure?')).toBeInTheDocument()

    // Click confirm button
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Confirmed deletion')).toBeInTheDocument()
  })

  it('opens prompt dialog, accepts input, and resolves with entered value', async () => {
    render(
      <FeedbackProvider>
        <TestFeedbackConsumer />
      </FeedbackProvider>
    )

    fireEvent.click(screen.getByText('Trigger Prompt'))
    expect(screen.getByText('Enter Reason')).toBeInTheDocument()

    const input = screen.getByRole('textbox')
    expect(input).toHaveValue('Default note')

    fireEvent.change(input, { target: { value: 'Custom rejection reason' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

    expect(await screen.findByText('Reason: Custom rejection reason')).toBeInTheDocument()
  })

  it('opens alert dialog and closes on OK click', async () => {
    render(
      <FeedbackProvider>
        <TestFeedbackConsumer />
      </FeedbackProvider>
    )

    fireEvent.click(screen.getByText('Trigger Alert'))
    expect(screen.getByText('Attention')).toBeInTheDocument()
    expect(screen.getByText('Read this notice')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByText('Attention')).not.toBeInTheDocument()
  })
})
