// RestRangeEditor behavior inventory
//
// - editing each field emits the updated controlled form value
// - clicking "Set all from default" copies the current default into all fields
// - an invalid field ordering renders the inline validation error

import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  RestRangeEditor,
  restRangeFormError,
  type RestRangeFormValue,
} from '../RestRangeEditor'

const VALID_VALUE: RestRangeFormValue = {
  minSeconds: '60',
  defaultSeconds: '90',
  maxSeconds: '120',
}

function renderEditor(value: RestRangeFormValue = VALID_VALUE) {
  const onChange = vi.fn()
  render(
    <MantineProvider>
      <RestRangeEditor value={value} onChange={onChange} />
    </MantineProvider>,
  )
  return { onChange, user: userEvent.setup() }
}

describe('RestRangeEditor', () => {
  it('editing each field emits the updated controlled form value', async () => {
    const { onChange, user } = renderEditor()

    await user.clear(screen.getByLabelText('Min'))
    await user.type(screen.getByLabelText('Min'), '45')
    await user.clear(screen.getByLabelText('Default'))
    await user.type(screen.getByLabelText('Default'), '75')
    await user.clear(screen.getByLabelText('Max'))
    await user.type(screen.getByLabelText('Max'), '105')

    expect(onChange).toHaveBeenCalledWith({ ...VALID_VALUE, minSeconds: '45' })
    expect(onChange).toHaveBeenCalledWith({ ...VALID_VALUE, defaultSeconds: '75' })
    expect(onChange).toHaveBeenCalledWith({ ...VALID_VALUE, maxSeconds: '105' })
  })

  it('clicking set all from default copies the current default into all fields', async () => {
    const { onChange, user } = renderEditor()

    await user.click(screen.getByRole('button', { name: 'Set all from default' }))

    expect(onChange).toHaveBeenCalledWith({
      minSeconds: '90',
      defaultSeconds: '90',
      maxSeconds: '90',
    })
  })

  it('an invalid field ordering renders the inline validation error', () => {
    renderEditor({ minSeconds: '100', defaultSeconds: '90', maxSeconds: '120' })

    expect(screen.getByText('Min must be less than or equal to default')).toBeInTheDocument()
  })
})

describe('restRangeFormError', () => {
  it.each([
    [{ ...VALID_VALUE, minSeconds: '0' }, 'Min must be a positive integer'],
    [{ ...VALID_VALUE, defaultSeconds: '1.5' }, 'Default must be a positive integer'],
    [{ ...VALID_VALUE, maxSeconds: '' }, 'Max must be a positive integer'],
    [
      { minSeconds: '100', defaultSeconds: '90', maxSeconds: '120' },
      'Min must be less than or equal to default',
    ],
    [
      { minSeconds: '60', defaultSeconds: '130', maxSeconds: '120' },
      'Default must be less than or equal to max',
    ],
  ])('returns the first useful error for %o', (value, expected) => {
    expect(restRangeFormError(value)).toBe(expected)
  })

  it('returns undefined for a valid range', () => {
    expect(restRangeFormError(VALID_VALUE)).toBeUndefined()
  })
})
