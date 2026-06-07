import { ActionIcon, Group } from '@mantine/core'
import { IconEdit, IconTrash } from '@tabler/icons-react'
import { PageHeader } from '../../components/PageHeader'

type Props = {
  title: string
  subtitle?: string
  showActions: boolean
  onBack: () => void
  onEdit: () => void
  onDelete: () => void
}

export function ProgressionBuilderHeader({
  title,
  subtitle,
  showActions,
  onBack,
  onEdit,
  onDelete,
}: Props) {
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      back={{ label: 'Back to exercise', onClick: onBack }}
      actions={showActions && (
        <Group gap="xs">
          <ActionIcon variant="subtle" aria-label="Edit" onClick={onEdit}>
            <IconEdit size={18} />
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            color="red"
            aria-label="Delete progression"
            onClick={onDelete}
          >
            <IconTrash size={18} />
          </ActionIcon>
        </Group>
      )}
    />
  )
}
