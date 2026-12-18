import {
  Alert, Box, Button, Card, Chip, InputAdornment, MenuItem, Pagination, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { EmptyState, ErrorState, PageHeader, StatusChip } from '../components/common'
import { formatDate } from '../utils'
import type { Shipment } from '../types'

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
          <Box className="table-scroll"><Table>
            <TableHead><TableRow><TableCell>Shipment</TableCell><TableCell>Customer</TableCell><TableCell>Route</TableCell><TableCell>Driver / vehicle</TableCell><TableCell>Est. delivery</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>{filtered.map((shipment) => (
              <TableRow key={shipment.id} hover className="clickable-row" tabIndex={0} aria-label={`Open shipment ${shipment.shipmentNumber}`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onNavigate(`shipment:${shipment.id}`) }} onClick={() => onNavigate(`shipment:${shipment.id}`)}>
                <TableCell><Typography sx={{ fontWeight: 700 }} variant="body2">{shipment.shipmentNumber}</Typography></TableCell>
                <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{shipment.customerName}</Typography><Typography variant="caption" color="text.secondary">{shipment.customerPhone}</Typography></TableCell>
                <TableCell><Typography variant="body2" noWrap sx={{ maxWidth: 250 }}>{shipment.pickupAddress}</Typography><Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', maxWidth: 250 }}>to {shipment.deliveryAddress}</Typography></TableCell>
                <TableCell><Typography variant="body2">{shipment.assignedDriverName ?? 'Unassigned'}</Typography><Typography variant="caption" color="text.secondary">{shipment.assignedVehicleNumber ?? '—'}</Typography></TableCell>
                <TableCell>{formatDate(shipment.estimatedDeliveryDate)}</TableCell>
                <TableCell><StatusChip status={shipment.status} /></TableCell>
                <TableCell><Button aria-label={`Open ${shipment.shipmentNumber}`} size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={(event) => { event.stopPropagation(); onNavigate(`shipment:${shipment.id}`) }}>Open</Button></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table></Box>
        )}
        {!loading && totalPages > 1 && <Box className="shipment-pagination">
          <Typography variant="caption" color="text.secondary">Page {currentPage + 1} of {totalPages}</Typography>
          <Pagination count={totalPages} page={currentPage + 1} onChange={(_, value) => onPageChange(value)} color="primary" size="small" aria-label="Shipment pages" />
        </Box>}
      </Card>
    </Box>
  )
}
