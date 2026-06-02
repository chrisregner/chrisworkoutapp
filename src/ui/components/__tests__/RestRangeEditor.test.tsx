// RestRangeEditor behavior inventory
//
// - editing each field rerenders the controlled input with the updated value
// - clicking "Set all from default" rerenders all fields with the current default
// - an invalid field ordering renders an accessible inline validation error
// - label prefixes distinguish multiple editors' inputs and set-all buttons

import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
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

function StatefulEditor({
  initialValue = VALID_VALUE,
  labelPrefix,
}: {
  initialValue?: RestRangeFormValue
  labelPrefix?: string
}) {
  const [value, setValue] = useState(initialValue)
  return <RestRangeEditor value={value} onChange={setValue} labelPrefix={labelPrefix} />
}

function renderEditor(initialValue: RestRangeFormValue = VALID_VALUE) {
  render(
    <MantineProvider>
      <StatefulEditor initialValue={initialValue} />
    </MantineProvider>,
  )
  return userEvent.setup()
}

describe('RestRangeEditor', () => {
  it('editing each field rerenders the controlled input with the updated value', async () => {
    const user = renderEditor()

    await user.clear(screen.getByLabelText('Min'))
    await user.type(screen.getByLabelText('Min'), '45')
    await user.clear(screen.getByLabelText('Default'))
    await user.type(screen.getByLabelText('Default'), '75')
    await user.clear(screen.getByLabelText('Max'))
    await user.type(screen.getByLabelText('Max'), '105')

    expect(screen.getByLabelText('Min')).toHaveValue('45')
    expect(screen.getByLabelText('Default')).toHaveValue('75')
    expect(screen.getByLabelText('Max')).toHaveValue('105')
  })

  it('clicking set all from default rerenders all fields with the current default', async () => {
    const user = renderEditor()

    await user.click(screen.getByRole('button', { name: 'Set all from default' }))

    expect(screen.getByLabelText('Min')).toHaveValue('90')
    expect(screen.getByLabelText('Default')).toHaveValue('90')
    expect(screen.getByLabelText('Max')).toHaveValue('90')
  })

  it('an invalid field ordering renders an accessible inline validation error', () => {
    renderEditor({ minSeconds: '100', defaultSeconds: '90', maxSeconds: '120' })

    const error = screen.getByRole('alert')
    expect(error).toHaveTextContent('Min must be less than or equal to default')
    expect(screen.getByLabelText('Min')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('group', { name: 'Rest range' })).toHaveAttribute('aria-describedby', error.id)
    expect(screen.getByRole('group', { name: 'Rest range' })).toHaveAttribute('aria-invalid', 'true')
  })

  it('label prefixes distinguish multiple editors inputs and set-all buttons', () => {
    render(
      <MantineProvider>
        <StatefulEditor labelPrefix="Warmup" />
        <StatefulEditor labelPrefix="Working" />
      </MantineProvider>,
    )

    expect(screen.getByLabelText('Warmup Min')).toBeInTheDocument()
    expect(screen.getByLabelText('Working Min')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Warmup rest range' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Working rest range' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Warmup Set all from default' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Working Set all from default' })).toBeInTheDocument()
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
