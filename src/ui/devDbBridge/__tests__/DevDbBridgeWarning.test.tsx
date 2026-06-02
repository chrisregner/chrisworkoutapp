import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DevDbBridgeWarning } from '../DevDbBridgeWarning'

describe('DevDbBridgeWarning', () => {
  it('warns that direct SQL bypasses invariants and writes require reload', () => {
    render(<DevDbBridgeWarning />, { wrapper: MantineProvider })
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Live database SQL bridge connected. Direct writes bypass domain invariants and repositories. Reload the page after writes to refresh UI state.',
    )
  })
})
