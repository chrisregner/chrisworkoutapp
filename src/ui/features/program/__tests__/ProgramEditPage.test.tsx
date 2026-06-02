/**
 * Behaviors covered:
 *
 * - Positional rest: adding a rest activity starts with a fixed 60-second range.
 * - Positional rest: editing fields and Set all from default updates the range editor.
 * - Freestyle rest: Add rest between sets reveals empty fields and Remove rest hides them.
 * - Validation: invalid positional rest ordering disables Create program.
 * - Validation: invalid freestyle rest ordering disables Create program.
 * - Persistence boundary: saved positional and freestyle rest ranges reopen with their values.
 * - Inversion: copied activities do not alias nested rest range form values.
 */

import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { DefinitionsService, ProgramAuthoringService } from '../../../../app'
import { makeTestDb } from '../../../../persistence/testing'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { ProgramEditPage, ProgramNewPage } from '../ProgramEditPage'
import {
  defaultExerciseActivity,
  defaultRestActivity,
  invertActivityForm,
} from '../programFormTypes'

function programRoutes() {
  return (
    <Routes>
      <Route path="/programs/new" element={<ProgramNewPage />} />
      <Route path="/programs/:id/edit" element={<ProgramEditPage />} />
      <Route path="/programs" element={<div>Programs list</div>} />
    </Routes>
  )
}

async function seedExercise(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  return service.createExercise({
    name: 'Press',
    quantifierType: 'reps',
    equipmentId: null,
  })
}

async function renderNewProgram() {
  const db = await makeTestDb()
  await seedExercise(db)
  return renderWithProviders(programRoutes(), { db, route: '/programs/new' })
}

async function choosePress(user: Awaited<ReturnType<typeof renderNewProgram>>['user']) {
  await user.click(screen.getByRole('textbox', { name: 'Exercise' }))
  await user.click(await screen.findByRole('option', { name: 'Press' }))
}

async function fillCreateBasics(user: Awaited<ReturnType<typeof renderNewProgram>>['user']) {
  await user.type(screen.getByRole('textbox', { name: /program name/i }), 'Range Program')
  await choosePress(user)
}

describe('ProgramEditPage', () => {
  it('starts added positional rest at 60/60/60', async () => {
    const { user } = await renderNewProgram()

    await user.click(screen.getByRole('button', { name: /^add rest$/i }))

    expect(screen.getByLabelText('Positional rest Min')).toHaveValue('60')
    expect(screen.getByLabelText('Positional rest Default')).toHaveValue('60')
    expect(screen.getByLabelText('Positional rest Max')).toHaveValue('60')
  })

  it('edits positional rest and sets all values from default', async () => {
    const { user } = await renderNewProgram()
    await user.click(screen.getByRole('button', { name: /^add rest$/i }))

    await user.clear(screen.getByLabelText('Positional rest Min'))
    await user.type(screen.getByLabelText('Positional rest Min'), '30')
    await user.clear(screen.getByLabelText('Positional rest Default'))
    await user.type(screen.getByLabelText('Positional rest Default'), '90')
    await user.clear(screen.getByLabelText('Positional rest Max'))
    await user.type(screen.getByLabelText('Positional rest Max'), '120')
    await user.click(screen.getByRole('button', { name: 'Positional rest Set all from default' }))

    expect(screen.getByLabelText('Positional rest Min')).toHaveValue('90')
    expect(screen.getByLabelText('Positional rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Positional rest Max')).toHaveValue('90')
  })

  it('reveals and removes freestyle rest fields', async () => {
    const { user } = await renderNewProgram()
    await choosePress(user)

    expect(screen.queryByLabelText('Freestyle rest Min')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))

    expect(screen.getByLabelText('Freestyle rest Min')).toHaveValue('')
    expect(screen.getByLabelText('Freestyle rest Default')).toHaveValue('')
    expect(screen.getByLabelText('Freestyle rest Max')).toHaveValue('')

    await user.click(screen.getByRole('button', { name: /remove rest/i }))
    expect(screen.queryByLabelText('Freestyle rest Min')).not.toBeInTheDocument()
  })

  it('disables Create program for invalid positional rest ordering', async () => {
    const { user } = await renderNewProgram()
    await fillCreateBasics(user)
    await user.click(screen.getByRole('button', { name: /^add rest$/i }))
    await user.clear(screen.getByLabelText('Positional rest Min'))
    await user.type(screen.getByLabelText('Positional rest Min'), '90')
    await user.clear(screen.getByLabelText('Positional rest Default'))
    await user.type(screen.getByLabelText('Positional rest Default'), '60')

    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('disables Create program for invalid freestyle rest ordering', async () => {
    const { user } = await renderNewProgram()
    await fillCreateBasics(user)
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.type(screen.getByLabelText('Freestyle rest Min'), '90')
    await user.type(screen.getByLabelText('Freestyle rest Default'), '60')
    await user.type(screen.getByLabelText('Freestyle rest Max'), '120')

    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('reopens saved positional and freestyle rest ranges', async () => {
    const db = await makeTestDb()
    await seedExercise(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: '/programs/new' })
    const { user } = rendered
    await fillCreateBasics(user)

    await user.click(screen.getByRole('button', { name: /^add rest$/i }))
    await user.clear(screen.getByLabelText('Positional rest Min'))
    await user.type(screen.getByLabelText('Positional rest Min'), '30')
    await user.clear(screen.getByLabelText('Positional rest Default'))
    await user.type(screen.getByLabelText('Positional rest Default'), '45')
    await user.clear(screen.getByLabelText('Positional rest Max'))
    await user.type(screen.getByLabelText('Positional rest Max'), '60')

    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.type(screen.getByLabelText('Freestyle rest Min'), '90')
    await user.type(screen.getByLabelText('Freestyle rest Default'), '120')
    await user.type(screen.getByLabelText('Freestyle rest Max'), '150')
    await user.click(screen.getByRole('button', { name: /create program/i }))
    expect(await screen.findByText('Programs list')).toBeInTheDocument()

    const [saved] = await new ProgramAuthoringService(db).listPrograms()
    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${saved!.id as string}/edit` })

    expect(await screen.findByLabelText('Positional rest Min')).toHaveValue('30')
    expect(screen.getByLabelText('Positional rest Default')).toHaveValue('45')
    expect(screen.getByLabelText('Positional rest Max')).toHaveValue('60')
    expect(screen.getByLabelText('Freestyle rest Min')).toHaveValue('90')
    expect(screen.getByLabelText('Freestyle rest Default')).toHaveValue('120')
    expect(screen.getByLabelText('Freestyle rest Max')).toHaveValue('150')
  })

  it('clones nested ranges when inverting activities', () => {
    const rest = defaultRestActivity()
    const invertedRest = invertActivityForm(rest)
    if (invertedRest.kind !== 'rest') throw new Error('expected rest activity')
    invertedRest.range.minSeconds = '30'
    expect(rest.range.minSeconds).toBe('60')

    const exercise = {
      ...defaultExerciseActivity(),
      fallbackRestBetweenSets: {
        minSeconds: '60',
        defaultSeconds: '90',
        maxSeconds: '120',
      },
    }
    const invertedExercise = invertActivityForm(exercise)
    if (invertedExercise.kind !== 'exercise' || !invertedExercise.fallbackRestBetweenSets) {
      throw new Error('expected exercise activity with fallback rest')
    }
    invertedExercise.fallbackRestBetweenSets.minSeconds = '30'
    expect(exercise.fallbackRestBetweenSets.minSeconds).toBe('60')
  })
})
