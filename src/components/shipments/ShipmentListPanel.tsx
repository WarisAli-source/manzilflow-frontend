import {
  Alert, Box, Button, Card, Chip, InputAdornment, MenuItem, Pagination, Stack,
  TextField, Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { GridTable } from '../grid'
import { EmptyState, ErrorState, PageHeader, StatusChip } from '../common'
import { formatDate } from '../../utils'
import type { Shipment } from '../../types'

type Props = {
  shipments: Shipment[]
  filtered: Shipment[]
  loading: boolean
  totalPages: number
  currentPage: number
  pageSize: number
  search: string
  isDriver: boolean
  canManage: boolean
  notice: string
  error: string
  onNoticeClose: () => void
  onRetry: () => void
  onSearchChange: (value: string) => void
  onPageSizeChange: (value: number) => void
  onPageChange: (value: number) => void
  onNavigate: (page: string) => void
}

export default function ShipmentListPanel({
  shipments, filtered, loading, totalPages, currentPage, pageSize, search, isDriver,
  canManage, notice, error, onNoticeClose, onRetry, onSearchChange, onPageSizeChange,
  onPageChange, onNavigate,
}: Props) {
  return (
    <Box>
      <PageHeader
        eyebrow={isDriver ? 'YOUR ROUTE' : 'SHIPMENT MANAGEMENT'}
        title={isDriver ? 'My assigned shipments' : 'Shipments'}
        description={isDriver ? 'Everything assigned to you, from pickup through delivery.' : 'Create, assign, and follow every shipment in your operation.'}
        action={canManage && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => onNavigate('create-shipment')}>Create shipment</Button>}
      />
      {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={onNoticeClose}>{notice}</Alert>}
      {error && <Box sx={{ mb: 2.5 }}><ErrorState message={error} retry={onRetry} /></Box>}
      <Card className="content-card">
        <Box className="list-toolbar">
          <TextField size="small" placeholder="Search this page…" value={search} onChange={(event) => onSearchChange(event.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} sx={{ width: { xs: '100%', sm: 300 } }} />
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip size="small" variant="outlined" label={`${filtered.length} shown on this page`} />
            <TextField select size="small" label="Rows" value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} sx={{ width: 105 }}>
              {[10, 20, 50, 100].map((size) => <MenuItem key={size} value={size}>{size} / page</MenuItem>)}
            </TextField>
          </Stack>
        </Box>
        {loading ? <Box sx={{ p: 3 }}><Typography color="text.secondary">Loading shipments…</Typography></Box> : filtered.length === 0 ? (
          <EmptyState title={shipments.length ? 'No matching shipments' : 'No shipments yet'} description={shipments.length ? 'Try another shipment number, customer, route, or status.' : isDriver ? 'Shipments assigned to you will appear here.' : 'Create a shipment to start tracking its journey.'} action={canManage && shipments.length === 0 && <Button variant="contained" onClick={() => onNavigate('create-shipment')}>Create shipment</Button>} />
        ) : (
          <GridTable search={false} pageSize={pageSize} columns={[
            { id: 'shipmentNumber', name: 'Shipment', value: (s) => s.shipmentNumber, render: (s) => <Typography sx={{ fontWeight: 700 }} variant="body2">{s.shipmentNumber}</Typography> },
            { id: 'customerName', name: 'Customer', value: (s) => s.customerName, render: (s) => <><Typography variant="body2" sx={{ fontWeight: 600 }}>{s.customerName}</Typography><Typography variant="caption" color="text.secondary">{s.customerPhone}</Typography></> },
            { id: 'route', name: 'Route', value: (s) => s.pickupAddress + ' → ' + s.deliveryAddress, render: (s) => <><Typography variant="body2" noWrap sx={{ maxWidth: 250 }}>{s.pickupAddress}</Typography><Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', maxWidth: 250 }}>to {s.deliveryAddress}</Typography></> },
            { id: 'driver', name: 'Driver / vehicle', value: (s) => s.assignedDriverName ?? 'Unassigned', render: (s) => <><Typography variant="body2">{s.assignedDriverName ?? 'Unassigned'}</Typography><Typography variant="caption" color="text.secondary">{s.assignedVehicleNumber ?? '—'}</Typography></> },
            { id: 'date', name: 'Est. delivery', value: (s) => s.estimatedDeliveryDate ?? '', render: (s) => formatDate(s.estimatedDeliveryDate) },
            { id: 'status', name: 'Status', value: (s) => s.status, render: (s) => <StatusChip status={s.status} /> },
            { id: 'open', name: '', sortable: false, value: () => '', render: (s) => <Button aria-label={`Open ${s.shipmentNumber}`} size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => onNavigate(`shipment:${s.id}`)}>Open</Button> },
          ]} rows={filtered} />
        )}
        {!loading && totalPages > 1 && <Box className="shipment-pagination">
          <Typography variant="caption" color="text.secondary">Page {currentPage + 1} of {totalPages}</Typography>
          <Pagination count={totalPages} page={currentPage + 1} onChange={(_, value) => onPageChange(value)} color="primary" size="small" aria-label="Shipment pages" />
        </Box>}
      </Card>
    </Box>
  )
}
