import { MantineProvider } from '@mantine/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ActionFooter } from '../ActionFooter'
import { PageHeader } from '../PageHeader'
import { ListRow } from '../ListRow'
import { OverflowActions } from '../OverflowActions'
import { SectionList } from '../SectionList'

describe('PagePatterns', () => {
  it('PageHeader renders title, optional back button, and trailing actions', async () => {
    const onBack = vi.fn()
    const user = userEvent.setup()

    render(
      <MantineProvider env="test">
        <PageHeader
          title="Equipment"
          back={{ label: 'Back to home', onClick: onBack }}
          actions={<button type="button">Add</button>}
        />
      </MantineProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Equipment' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to home' }))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })

  it('ListRow renders as a named tappable row and calls onClick', async () => {
    const onClick = vi.fn()
    const user = userEvent.setup()

    render(
      <MantineProvider env="test">
        <ListRow
          title="Kettlebells"
          summary="2 pieces · kg"
          badges={['combinable']}
          onClick={onClick}
        />
      </MantineProvider>,
    )

    await user.click(screen.getByRole('button', { name: /kettlebells/i }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(screen.getByText('2 pieces · kg')).toBeInTheDocument()
    expect(screen.getByText('combinable')).toBeInTheDocument()
  })

  it('ListRow renders a static row when no click action exists', () => {
    render(
      <MantineProvider env="test">
        <ListRow title="Rolling Strength" summary="1 microcycle · 1 day" />
      </MantineProvider>,
    )

    expect(screen.getByText('Rolling Strength')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /rolling strength/i })).not.toBeInTheDocument()
  })

  it('OverflowActions exposes menu items by accessible name and invokes callbacks', async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    const user = userEvent.setup()

    render(
      <MantineProvider env="test">
        <OverflowActions
          label="Equipment actions"
          actions={[
            { label: 'Edit', onClick: onEdit },
            { label: 'Delete', color: 'red', onClick: onDelete },
          ]}
        />
      </MantineProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Equipment actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Equipment actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('ActionFooter exposes its footer content', () => {
    render(
      <MantineProvider env="test">
        <ActionFooter>
          <button type="button">Save</button>
        </ActionFooter>
      </MantineProvider>,
    )

    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('SectionList renders label and value rows', () => {
    render(
      <MantineProvider env="test">
        <SectionList
          title="Details"
          items={[
            { label: 'Program', value: 'Rolling Strength' },
            { label: 'Days', value: <strong>1 day</strong> },
          ]}
        />
      </MantineProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument()
    expect(screen.getByText('Program')).toBeInTheDocument()
    expect(screen.getByText('Rolling Strength')).toBeInTheDocument()
    expect(screen.getByText('Days')).toBeInTheDocument()
    expect(screen.getByText('1 day')).toBeInTheDocument()
  })
})
