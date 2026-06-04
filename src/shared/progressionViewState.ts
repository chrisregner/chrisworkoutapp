export type SortColumn = 'resistance' | 'sets' | 'reps'
export type SortDirection = 'asc' | 'desc'
export type SortOrder = readonly { column: SortColumn; direction: SortDirection }[]
