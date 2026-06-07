import type { ReactNode } from 'react'
import { Box, Group, Stack, Text, Title } from '@mantine/core'

export type SectionListItem = {
  label: string
  value: ReactNode
}

type SectionListProps = {
  title?: string
  items: readonly SectionListItem[]
}

export function SectionList({ title, items }: SectionListProps) {
  return (
    <Stack gap="xs">
      {title && <Title order={3}>{title}</Title>}
      <Stack gap={0}>
        {items.map(item => (
          <Group
            key={item.label}
            justify="space-between"
            align="flex-start"
            wrap="nowrap"
            py="sm"
            style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}
          >
            <Text size="sm" c="dimmed" miw={0} style={{ overflowWrap: 'anywhere' }}>
              {item.label}
            </Text>
            <Box fz="sm" ta="right" miw={0} style={{ overflowWrap: 'anywhere' }}>
              {item.value}
            </Box>
          </Group>
        ))}
      </Stack>
    </Stack>
  )
}
