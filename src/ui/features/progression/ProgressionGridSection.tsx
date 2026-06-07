import { ActionIcon, Divider, Group, Stack, Text } from '@mantine/core'
import { IconX } from '@tabler/icons-react'
import type { ExerciseDef } from '../../../domain'
import { ProgressionGrid } from './ProgressionGrid'
import {
  resistanceTotal,
  type ResistanceConfig,
  type SortEntry,
} from './saveProgressionState'
import type { useSaveProgressionForm } from './useSaveProgressionForm'

type ProgressionForm = ReturnType<typeof useSaveProgressionForm>

type Props = {
  exercise: ExerciseDef
  form: ProgressionForm
  sortOrder: [SortEntry, SortEntry, SortEntry]
  readOnly: boolean
}

function cellDisplayLabel(cellId: string, configs: ResistanceConfig[]): string {
  const [configId, sets, reps] = cellId.split('|')
  const label = configs.find(config => config.id === configId)?.label ?? '?'
  return `${label} ×${sets}×${reps}`
}

function cellVolume(cellId: string, configs: ResistanceConfig[]): number {
  const [configId, sets, reps] = cellId.split('|')
  const config = configs.find(item => item.id === configId)
  const resistance = config ? resistanceTotal(config.source) : 0
  return (resistance || 1) * Number(sets) * Number(reps)
}

function pct(part: number, whole: number): string {
  if (whole === 0) return '—'
  return `${Math.round((part / whole) * 100)}%`
}

export function ProgressionGridSection({ exercise, form, sortOrder, readOnly }: Props) {
  const stepCount = form.kind === 'linear' ? form.selectedCells.length : form.pairs.length

  return (
    <>
      <Divider label="Progression grid" labelPosition="left" />

      {form.kind === 'heavyLight' && (
        <Text size="xs" c="dimmed">
          Tap a cell for the heavy half, then a cell for the light half to form a step.
          Re-tap a pending heavy cell to cancel. Remove steps from the list below.
        </Text>
      )}

      {form.kind === 'linear' ? (
        <ProgressionGrid
          mode="linear"
          configs={form.configs}
          setsValues={form.setsValues}
          repValues={form.repValues}
          sortOrder={sortOrder}
          selectedCells={form.selectedCells}
          quantifierType={exercise.quantifierType}
          onToggleCell={form.toggleCell}
          readOnly={readOnly}
        />
      ) : (
        <ProgressionGrid
          mode="heavyLight"
          configs={form.configs}
          setsValues={form.setsValues}
          repValues={form.repValues}
          sortOrder={sortOrder}
          pairs={form.pairs}
          pendingHeavy={form.pendingHeavy}
          quantifierType={exercise.quantifierType}
          onToggleCell={form.toggleCell}
          readOnly={readOnly}
        />
      )}

      {form.kind === 'heavyLight' && form.pairs.length > 0 && (
        <Stack gap={4}>
          {form.pairs.map((pair, index) => {
            const heavyVolume = cellVolume(pair.heavy, form.configs)
            const lightVolume = cellVolume(pair.light, form.configs)
            return (
              <Group key={`${pair.heavy}:${pair.light}:${index}`} gap="xs" wrap="nowrap">
                <Stack gap={0} style={{ flex: 1 }}>
                  <Text size="xs">
                    Step {index + 1}: H {cellDisplayLabel(pair.heavy, form.configs)} / L{' '}
                    {cellDisplayLabel(pair.light, form.configs)}
                  </Text>
                  <Text size="xs" c="dimmed">
                    H vol {heavyVolume} ({pct(heavyVolume, lightVolume)}) / L vol {lightVolume}{' '}
                    ({pct(lightVolume, heavyVolume)})
                  </Text>
                </Stack>
                {!readOnly && (
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="red"
                    onClick={() => form.removePair(index)}
                    aria-label={`Remove step ${index + 1}`}
                  >
                    <IconX size={14} />
                  </ActionIcon>
                )}
              </Group>
            )
          })}
        </Stack>
      )}

      {stepCount > 0 && (
        <Text size="xs" c="dimmed">
          {stepCount} step{stepCount !== 1 ? 's' : ''} selected
        </Text>
      )}

      {form.pendingHeavy && (
        <Text size="xs" c="red">
          Heavy half selected. Tap a cell to set the light half, or re-tap to cancel.
        </Text>
      )}
    </>
  )
}
