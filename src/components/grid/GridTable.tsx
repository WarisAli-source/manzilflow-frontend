import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Box, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TableSortLabel, TextField, Typography,
} from '@mui/material'
import { api } from '../../api'

export type GridColumn<T> = {
  /** Unique column id. In server mode this is the sort field sent to the API. */
  id: string
  name: string
  /** Plain value used for searching and sorting. */
  value: (row: T) => string | number
  /** Optional rich cell content; falls back to the plain value. */
  render?: (row: T) => ReactNode
  sortable?: boolean
}

/** Server mode: the API pages, searches and sorts. Expects a Spring `Page` and `page`, `size`, `q`, `sort=field,dir`. */
export type GridServer = {
  /** Path after /api/v1, for example `/platform/go/orders/page`. */
  url: string
  token: string
  params?: Record<string, string>
}

type Props<T> = {
  columns: GridColumn<T>[]
  /** Client mode data. Ignored when `server` is set. */
  rows?: T[]
  server?: GridServer
  pageSize?: number
  search?: boolean
  emptyText?: string
}

type Page<T> = { content: T[]; totalElements: number }

function compare(a: string | number, b: string | number) {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * Generic table with searching, sorting and pagination, in the app's MUI styling.
 * Pass `rows` for in-memory data, or `server` to page, search and sort on the API.
 */
export default function GridTable<T>({ columns, rows = [], server, pageSize = 10, search = true, emptyText = 'Nothing here yet.' }: Props<T>) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [sortId, setSortId] = useState<string | null>(null)
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(pageSize)
  const [remote, setRemote] = useState<{ key: string; rows: T[]; total: number; error: string } | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(input.trim()); setPage(0) }, server ? 350 : 0)
    return () => window.clearTimeout(timer)
  }, [input, server])

  const serverKey = server ? JSON.stringify([server.url, server.params, query, sortId, direction, page, size]) : ''
  useEffect(() => {
    if (!server) return
    let cancelled = false
    const parts = Object.entries({ ...server.params, page: String(page), size: String(size), q: query, sort: sortId ? sortId + ',' + direction : '' })
      .filter(([, v]) => v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v))
    api.raw<Page<T>>('GET', server.url + '?' + parts.join('&'), undefined, server.token)
      .then((result) => { if (!cancelled) setRemote({ key: serverKey, rows: result.content, total: result.totalElements, error: '' }) })
      .catch((e) => { if (!cancelled) setRemote({ key: serverKey, rows: [], total: 0, error: e instanceof Error ? e.message : 'Could not load.' }) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey, server?.token])

  const local = useMemo(() => {
    if (server) return { rows: [] as T[], total: 0 }
    const needle = query.toLowerCase()
    let list = needle ? rows.filter((row) => columns.some((c) => String(c.value(row)).toLowerCase().includes(needle))) : rows
    const column = columns.find((c) => c.id === sortId)
    if (column) {
      const factor = direction === 'asc' ? 1 : -1
      list = [...list].sort((a, b) => compare(column.value(a), column.value(b)) * factor)
    }
    return { rows: list, total: list.length }
  }, [server, rows, columns, query, sortId, direction])

  const loading = Boolean(server) && remote?.key !== serverKey
  const total = server ? (remote?.total ?? 0) : local.total
  const lastPage = Math.max(0, Math.ceil(total / size) - 1)
  const safePage = server ? page : Math.min(page, lastPage)
  const visible = server ? (remote?.rows ?? []) : local.rows.slice(safePage * size, safePage * size + size)

  function sortBy(id: string) {
    if (sortId === id) setDirection(direction === 'asc' ? 'desc' : 'asc')
    else { setSortId(id); setDirection('asc') }
    setPage(0)
  }

  return (
    <Box>
      {search && <TextField size="small" placeholder="Search…" value={input} onChange={(e) => setInput(e.target.value)} sx={{ mb: 1.5, width: { xs: '100%', sm: 320 } }} />}
      {server && remote?.error && <Typography color="error" variant="body2" sx={{ mb: 1 }}>{remote.error}</Typography>}
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <TableContainer sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity .2s' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {columns.map((c) => (
                  <TableCell key={c.id} sx={{ fontWeight: 700 }} sortDirection={sortId === c.id ? direction : false}>
                    {c.sortable === false || !c.name
                      ? c.name
                      : <TableSortLabel active={sortId === c.id} direction={sortId === c.id ? direction : 'asc'} onClick={() => sortBy(c.id)}>{c.name}</TableSortLabel>}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow><TableCell colSpan={columns.length}><Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{loading ? 'Loading…' : query ? 'No matches.' : emptyText}</Typography></TableCell></TableRow>
              ) : visible.map((row, index) => (
                <TableRow key={index} hover>
                  {columns.map((c) => <TableCell key={c.id}>{c.render ? c.render(row) : c.value(row)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {total > Math.min(pageSize, 10) && (
          <TablePagination component="div" count={total} page={safePage} rowsPerPage={size} rowsPerPageOptions={[10, 20, 50, 100]}
            onPageChange={(_, value) => setPage(value)} onRowsPerPageChange={(e) => { setSize(Number(e.target.value)); setPage(0) }} />
        )}
      </Paper>
    </Box>
  )
}
