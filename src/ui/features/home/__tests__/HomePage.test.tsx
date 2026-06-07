/**
 * Behaviors covered:
 *
 * - Empty state: when no programs exist, the home route shows a no-calendar empty state and primary Programs entry.
 * - Populated state: when programs exist, the home route shows a program summary and keeps Programs navigation available.
 */

import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgramAuthoringService, DefinitionsService } from '../../../../app'
import { newId } from '../../../../shared'
import { makeTestDb } from '../../../../persistence/testing'
import { App } from '../../../App'
import { idValue } from '../../../boundaries/domainValues'
import { renderWithProviders } from '../../../testing/renderWithProviders'

async function seedProgram(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const definitions = new DefinitionsService(db)
  const exercise = await definitions.createExercise({
    name: 'Mobility Press',
    quantifierType: 'reps',
    equipmentId: null,
  })
  const programs = new ProgramAuthoringService(db)

  await programs.createProgram({
    name: 'Rolling Strength',
    microcycles: [
      {
        id: newId(),
        label: 'Main',
        days: [
          {
            id: newId(),
            label: 'Day 1',
            activities: [
              {
                kind: 'exercise',
                exerciseId: idValue(exercise.id),
                fallback: { sets: 1, quantifierValue: 1 },
              },
              {
                kind: 'rest',
                label: 'Reset',
                range: {
                  minSeconds: 60,
                  defaultSeconds: 60,
                  maxSeconds: 60,
                },
              },
            ],
          },
        ],
      },
    ],
  })
}

describe('HomePage', () => {
  it('shows a no-calendar empty state and primary Programs entry when no programs exist', async () => {
    await renderWithProviders(<App />, { route: '/' })

    expect(await screen.findByRole('heading', { name: /next workout/i })).toBeInTheDocument()
    expect(await screen.findByText(/no program exists yet/i)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^programs$/i })[0]).toHaveAttribute('href', '/programs')

    for (const weekday of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']) {
      expect(screen.queryByText(weekday)).not.toBeInTheDocument()
    }
  })

  it('shows a program summary and keeps Programs navigation available when programs exist', async () => {
    const db = await makeTestDb()
    await seedProgram(db)

    await renderWithProviders(<App />, { db, route: '/' })

    expect(await screen.findByText('Rolling Strength')).toBeInTheDocument()
    expect(screen.getByText(/1 microcycle/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /rolling strength/i })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^programs$/i })[0]).toHaveAttribute('href', '/programs')
  })
})
