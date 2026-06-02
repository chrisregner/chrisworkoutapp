import { Button, Fieldset, Stack } from '@mantine/core'
import { RestRangeEditor } from '../../components/RestRangeEditor'
import {
  EMPTY_REST_RANGE,
  type HeavyLightRestForm,
  type OptionalRestRangeForm,
  type ProgressionKind,
} from './saveProgressionState'

type Props = {
  kind: ProgressionKind
  readOnly: boolean
  linearRestBetweenSets: OptionalRestRangeForm
  setLinearRestBetweenSets: (value: OptionalRestRangeForm) => void
  heavyLightRestBetweenSets: HeavyLightRestForm
  setHeavyLightRestBetweenSets: (value: HeavyLightRestForm) => void
}

const emptyRestRange = () => ({ ...EMPTY_REST_RANGE })

export function ProgressionRestFieldset({
  kind,
  readOnly,
  linearRestBetweenSets,
  setLinearRestBetweenSets,
  heavyLightRestBetweenSets,
  setHeavyLightRestBetweenSets,
}: Props) {
  if (kind === 'linear') {
    if (linearRestBetweenSets === null) {
      return readOnly ? null : (
        <Button variant="light" onClick={() => setLinearRestBetweenSets(emptyRestRange())}>
          Add rest between sets
        </Button>
      )
    }

    return (
      <Fieldset legend="Rest between sets" disabled={readOnly}>
        <Stack gap="sm">
          <RestRangeEditor value={linearRestBetweenSets} onChange={setLinearRestBetweenSets} labelPrefix="Rest" />
          {!readOnly && (
            <Button color="red" variant="subtle" onClick={() => setLinearRestBetweenSets(null)}>
              Remove rest between sets
            </Button>
          )}
        </Stack>
      </Fieldset>
    )
  }

  if (heavyLightRestBetweenSets === null) {
    return readOnly ? null : (
      <Button
        variant="light"
        onClick={() => setHeavyLightRestBetweenSets({
          shared: emptyRestRange(),
          heavy: null,
          light: null,
        })}
      >
        Add rest between sets
      </Button>
    )
  }

  const rest = heavyLightRestBetweenSets
  return (
    <Fieldset legend="Rest between sets" disabled={readOnly}>
      <Stack gap="sm">
        <RestRangeEditor
          value={rest.shared}
          onChange={shared => setHeavyLightRestBetweenSets({ ...rest, shared })}
          labelPrefix="Shared rest"
        />
        {rest.heavy ? (
          <>
            <RestRangeEditor
              value={rest.heavy}
              onChange={heavy => setHeavyLightRestBetweenSets({ ...rest, heavy })}
              labelPrefix="Heavy override"
            />
            {!readOnly && (
              <Button variant="subtle" onClick={() => setHeavyLightRestBetweenSets({ ...rest, heavy: null })}>
                Remove Heavy override
              </Button>
            )}
          </>
        ) : !readOnly && (
          <Button variant="light" onClick={() => setHeavyLightRestBetweenSets({ ...rest, heavy: { ...rest.shared } })}>
            Add Heavy override
          </Button>
        )}
        {rest.light ? (
          <>
            <RestRangeEditor
              value={rest.light}
              onChange={light => setHeavyLightRestBetweenSets({ ...rest, light })}
              labelPrefix="Light override"
            />
            {!readOnly && (
              <Button variant="subtle" onClick={() => setHeavyLightRestBetweenSets({ ...rest, light: null })}>
                Remove Light override
              </Button>
            )}
          </>
        ) : !readOnly && (
          <Button variant="light" onClick={() => setHeavyLightRestBetweenSets({ ...rest, light: { ...rest.shared } })}>
            Add Light override
          </Button>
        )}
        {!readOnly && (
          <Button color="red" variant="subtle" onClick={() => setHeavyLightRestBetweenSets(null)}>
            Remove rest between sets
          </Button>
        )}
      </Stack>
    </Fieldset>
  )
}
