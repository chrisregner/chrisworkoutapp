import type { ReactNode } from 'react'
import { ActionIcon, Group, Stack, Title, Text } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'

type PageHeaderBack = {
  label: string
  onClick: () => void
}

type PageHeaderProps = {
  title: string
  subtitle?: string
  back?: PageHeaderBack
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, back, actions }: PageHeaderProps) {
  return (
    <Group justify="space-between" align="flex-start" wrap="nowrap">
      <Group gap="sm" align="flex-start" wrap="nowrap" miw={0}>
        {back && (
          <ActionIcon
            variant="subtle"
            size="lg"
            aria-label={back.label}
            onClick={back.onClick}
          >
            <IconArrowLeft size={20} />
          </ActionIcon>
        )}
        <Stack gap={2} miw={0}>
          <Title order={2} style={{ overflowWrap: 'anywhere' }}>
            {title}
          </Title>
          {subtitle && (
            <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
              {subtitle}
            </Text>
          )}
        </Stack>
      </Group>
      {actions && <Group gap="xs">{actions}</Group>}
    </Group>
  )
}
