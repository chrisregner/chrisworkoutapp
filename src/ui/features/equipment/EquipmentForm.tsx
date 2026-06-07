import { Alert, Button, Stack, TextInput } from '@mantine/core'
import { useForm } from '@mantine/form'
import { EquipmentPiecesSection } from './EquipmentPiecesSection'
import { EquipmentSettingsSection } from './EquipmentSettingsSection'
import { useSaveEquipment } from './useSaveEquipment'
import { idValue, numericValue } from '../../boundaries/domainValues'
import type { EquipmentDef, Unit } from '../../../domain'

type PieceField = { id: string | undefined; resistance: string; quantity: string }
type FormValues = {
  name: string
  description: string
  isCombinable: boolean
  unit: Unit
  pieces: PieceField[]
}

type Props = {
  equipment?: EquipmentDef
  submitLabel: string
  onSaved: (equipmentId?: string) => void
}

function buildInitialValues(equipment?: EquipmentDef): FormValues {
  if (equipment) {
    return {
      name: equipment.name,
      description: equipment.description ?? '',
      isCombinable: equipment.isCombinable,
      unit: equipment.unit,
      pieces: [...equipment.pieces]
        .sort((a, b) => numericValue(a.resistance) - numericValue(b.resistance))
        .map(p => ({
          id: idValue(p.id),
          resistance: String(numericValue(p.resistance)),
          quantity: String(numericValue(p.quantity)),
        })),
    }
  }

  return {
    name: '',
    description: '',
    isCombinable: false,
    unit: 'kg',
    pieces: [{ id: undefined, resistance: '', quantity: '1' }],
  }
}

export function EquipmentForm({ equipment, submitLabel, onSaved }: Props) {
  const form = useForm<FormValues>({
    mode: 'controlled',
    initialValues: buildInitialValues(equipment),
    validate: {
      name: v => (v.trim() ? null : 'Name required'),
      pieces: {
        resistance: (v: string) => {
          const n = Number(v)
          return !v || Number.isNaN(n) || n <= 0 ? 'Must be > 0' : null
        },
        quantity: (v: string) => {
          const n = Number(v)
          return !v || Number.isNaN(n) || n <= 0 || !Number.isInteger(n) ? 'Must be whole number > 0' : null
        },
      },
    },
  })

  const { mutate, isPending: loading, error } = useSaveEquipment({
    onSuccess: () => onSaved(equipment ? idValue(equipment.id) : undefined),
  })

  function handleSubmit(values: FormValues) {
    const input = {
      name: values.name.trim(),
      description: values.description.trim() || undefined,
      isCombinable: values.isCombinable,
      unit: values.unit,
      pieces: values.pieces.map((p, i) => ({
        id: p.id,
        resistance: Number(p.resistance),
        quantity: Number(p.quantity),
        position: i,
      })),
    }

    if (equipment) {
      mutate({ mode: 'update', id: idValue(equipment.id), input })
    } else {
      mutate({ mode: 'create', input })
    }
  }

  const unit = form.getValues().unit

  return (
    <form onSubmit={form.onSubmit(handleSubmit)}>
      <Stack gap="md">
        {error && <Alert color="red">{error.message}</Alert>}

        <TextInput label="Name" placeholder="e.g. Barbell" {...form.getInputProps('name')} />

        <TextInput label="Notes" placeholder="Optional" {...form.getInputProps('description')} />

        <EquipmentSettingsSection form={form} />

        <EquipmentPiecesSection form={form} unit={unit} />

        <Button type="submit" loading={loading} mt="sm">
          {submitLabel}
        </Button>
      </Stack>
    </form>
  )
}
