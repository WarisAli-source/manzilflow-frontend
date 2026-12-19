import { useMemo, type ReactNode } from 'react'
import { Grid, _ } from 'gridjs-react'
import 'gridjs/dist/theme/mermaid.css'
import './grid.css'

export type GridColumn<T> = {
  /** Unique column id. In server mode this is the sort field sent to the API. */
  id: string
  name: string
  /** Plain value used for searching and sorting (client mode) and as the cell value. */
  value: (row: T) => string | number
  /** Optional rich cell content; falls back to the plain value. */
  render?: (row: T) => ReactNode
  sortable?: boolean
  width?: string
}

/** Server mode: Grid.js asks the API for each page, search term and sort. */
export type GridServer = {
  /** Endpoint returning `{ content: T[], totalElements: number }` (Spring Page). */
  url: string
  token?: string
  /** Extra query parameters. */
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

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

function withQuery(url: string, params: Record<string, string | number | undefined>) {
  const query = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&')
  return query ? url + (url.includes('?') ? '&' : '?') + query : url
}

/**
 * Generic Grid.js table with searching, sorting and pagination.
 * Pass `rows` for in-memory data, or `server` to page, search and sort on the API.
 */
export default function GridTable<T>({ columns, rows = [], server, pageSize = 10, search = true, emptyText = 'Nothing here yet.' }: Props<T>) {
  // Rebuild the Grid.js config only when the data (or server query) really changes, so parent
  // re-renders and polling don't reset the user's page, search or sort.
  const signature = server
    ? JSON.stringify([server.url, server.token, server.params, pageSize, search, emptyText, columns.map((c) => c.id + c.name)])
    : JSON.stringify([rows.map((row) => columns.map((c) => c.value(row))), columns.map((c) => c.id + c.name), pageSize, search, emptyText])
  const config = useMemo(() => {
    const language = { noRecordsFound: emptyText, search: { placeholder: 'Search…' } }
    const sortable = columns.map((c) => c.sortable !== false)
    if (!server) {
      const cols = [
        ...columns.map((c, i) => ({
          id: c.id, name: c.name, sort: sortable[i], width: c.width,
          formatter: c.render ? (_cell: unknown, row: { cells: { data: unknown }[] }) => _(c.render!(rows[row.cells[columns.length].data as number])) : undefined,
        })),
        { id: '__index', name: '', hidden: true },
      ]
      const data = rows.map((row, index) => [...columns.map((c) => c.value(row)), index])
      return { columns: cols, data, search, sort: true, pagination: { limit: pageSize }, language }
    }
    const headers = server.token ? { Authorization: 'Bearer ' + server.token } : undefined
    const base = API_BASE + '/api/v1' + server.url
    const cols = columns.map((c, i) => ({
      id: c.id, name: c.name, sort: sortable[i], width: c.width,
      formatter: c.render ? (_cell: unknown, row: { cells: { data: unknown }[] }) => _(c.render!(row.cells[columns.length].data as T)) : undefined,
    }))
    cols.push({ id: '__row', name: '', hidden: true } as never)
    return {
      columns: cols,
      search: search ? { server: { url: (prev: string, keyword: string) => withQuery(prev, { q: keyword }) } } : false,
      sort: {
        multiColumn: false,
        server: {
          url: (prev: string, sorted: { index: number; direction: 1 | -1 }[]) => {
            if (!sorted.length) return prev
            return withQuery(prev, { sort: columns[sorted[0].index].id + ',' + (sorted[0].direction === 1 ? 'asc' : 'desc') })
          },
        },
      },
      pagination: {
        limit: pageSize,
        server: { url: (prev: string, page: number, limit: number) => withQuery(prev, { page, size: limit }) },
      },
      server: {
        url: withQuery(base, { ...server.params, page: 0, size: pageSize }),
        headers,
        then: (page: { content: T[] }) => page.content.map((row) => [...columns.map((c) => c.value(row)), row]),
        total: (page: { totalElements: number }) => page.totalElements,
      },
      language,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  return (
    <div className="grid-table">
      <Grid {...(config as object)} />
    </div>
  )
}
