import { useMemo, useState, type ReactNode } from 'react'
import { Box, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel } from '@mui/material'
import { EmptyState } from './EmptyState.js'
import { SkeletonList } from './LoadingBlock.js'

export type Column<T> = {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** Provide to make the column sortable. */
  sortValue?: (row: T) => string | number
  align?: 'left' | 'right' | 'center'
  width?: number | string
}

type Props<T> = {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  loading?: boolean
  emptyTitle?: string
  emptyHint?: string
  pageSize?: number
  onRowClick?: (row: T) => void
  dense?: boolean
}

/** Sortable, paginated table with loading and empty states. Sorting and paging are client-side. */
export function DataTable<T>({ columns, rows, rowKey, loading, emptyTitle = 'Nothing here yet', emptyHint, pageSize = 10, onRowClick, dense }: Props<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(pageSize)

  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === sortKey)
    if (!column?.sortValue) return rows
    const get = column.sortValue
    const factor = direction === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b)
      return (x < y ? -1 : x > y ? 1 : 0) * factor
    })
  }, [rows, columns, sortKey, direction])

  const lastPage = Math.max(0, Math.ceil(sorted.length / size) - 1)
  const safePage = Math.min(page, lastPage)
  const visible = sorted.slice(safePage * size, safePage * size + size)

  if (loading && rows.length === 0) return <SkeletonList rows={4} height={48} />
  if (rows.length === 0) return <EmptyState title={emptyTitle} hint={emptyHint} />

  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <TableContainer sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
        <Table size={dense ? 'small' : 'medium'}>
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell key={c.key} align={c.align} sx={{ fontWeight: 700, width: c.width }} sortDirection={sortKey === c.key ? direction : false}>
                  {c.sortValue ? (
                    <TableSortLabel active={sortKey === c.key} direction={sortKey === c.key ? direction : 'asc'}
                      onClick={() => { setDirection(sortKey === c.key && direction === 'asc' ? 'desc' : 'asc'); setSortKey(c.key) }}>
                      {c.header}
                    </TableSortLabel>
                  ) : c.header}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((row) => (
              <TableRow key={rowKey(row)} hover={!!onRowClick} onClick={onRowClick ? () => onRowClick(row) : undefined} sx={{ cursor: onRowClick ? 'pointer' : 'default' }}>
                {columns.map((c) => <TableCell key={c.key} align={c.align}>{c.render(row)}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {sorted.length > Math.min(size, 5) && (
        <Box>
          <TablePagination component="div" count={sorted.length} page={safePage} rowsPerPage={size} rowsPerPageOptions={[5, 10, 25, 50]}
            onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setSize(Number(e.target.value)); setPage(0) }} />
        </Box>
      )}
    </Paper>
  )
}
