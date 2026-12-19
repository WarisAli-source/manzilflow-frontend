import { useCallback, useEffect, useState } from 'react'
import {
  Avatar, Box, Button, Card, CardContent, Chip, Grid, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined'
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined'
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined'
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined'
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded'
import { api, ApiError } from '../api'
import type { AdminMetrics, AuthUser, DispatcherMetrics, Shipment } from '../types'
import { EmptyState, ErrorState, PageHeader, StatusChip } from '../components/common'
import { formatCurrency, formatDate } from '../utils'

type Props = {
  user: AuthUser
  onNavigate: (page: string) => void
}

type Metric = { label: string; value: string | number; hint: string; icon: typeof Inventory2OutlinedIcon; tone: string }

export default function DashboardPage({ user, onNavigate }: Props) {
  const [admin, setAdmin] = useState<AdminMetrics | null>(null)
  const [dispatcher, setDispatcher] = useState<DispatcherMetrics | null>(null)
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [metrics, shipmentList] = await Promise.all([
        user.role === 'COMPANY_ADMIN' ? api.adminDashboard(user.accessToken) : api.dispatcherDashboard(user.accessToken),
        api.shipments(user.accessToken, 0, 5),
      ])
      if (user.role === 'COMPANY_ADMIN') setAdmin(metrics as AdminMetrics)
      else setDispatcher(metrics as DispatcherMetrics)
      setShipments(shipmentList.content)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const metrics: Metric[] = user.role === 'COMPANY_ADMIN' && admin
    ? [
      { label: 'Total shipments', value: admin.totalShipments, hint: 'All shipments to date', icon: Inventory2OutlinedIcon, tone: 'violet' },
      { label: 'Active shipments', value: admin.activeShipments, hint: 'Currently on the move', icon: RouteOutlinedIcon, tone: 'blue' },
      { label: 'Delivered', value: admin.deliveredShipments, hint: 'Successfully completed', icon: TaskAltOutlinedIcon, tone: 'green' },
      { label: 'Cancelled', value: admin.cancelledShipments, hint: 'Cancelled shipments', icon: WarningAmberRoundedIcon, tone: 'amber' },
      { label: 'Active drivers', value: admin.totalDrivers, hint: 'Ready for assignment', icon: PeopleAltOutlinedIcon, tone: 'blue' },
      { label: 'Active vehicles', value: admin.totalVehicles, hint: 'In your fleet', icon: LocalShippingOutlinedIcon, tone: 'violet' },
      { label: 'Total revenue', value: formatCurrency(admin.totalRevenue), hint: 'Across all invoices', icon: PaymentsOutlinedIcon, tone: 'green' },
      { label: 'Pending payments', value: formatCurrency(admin.pendingPaymentAmount), hint: `${admin.pendingPaymentCount} unpaid invoices`, icon: PaymentsOutlinedIcon, tone: 'amber' },
    ]
    : dispatcher
      ? [
        { label: "Today's shipments", value: dispatcher.todaysShipments, hint: 'Created today (UTC)', icon: Inventory2OutlinedIcon, tone: 'violet' },
        { label: 'Awaiting dispatch', value: dispatcher.assignedShipments, hint: 'Assigned to a driver', icon: RouteOutlinedIcon, tone: 'blue' },
        { label: 'In transit', value: dispatcher.inTransitShipments, hint: 'Currently on the road', icon: LocalShippingOutlinedIcon, tone: 'green' },
        { label: 'Delayed deliveries', value: dispatcher.delayedDeliveries, hint: 'Past estimated delivery', icon: WarningAmberRoundedIcon, tone: 'amber' },
      ]
      : []

  return (
    <Box>
      <PageHeader
        eyebrow={user.role === 'COMPANY_ADMIN' ? 'COMPANY OVERVIEW' : 'DISPATCH OPERATIONS'}
        title={`Good ${getGreeting()}, ${user.firstName}`}
        description={user.role === 'COMPANY_ADMIN' ? 'Here’s what’s happening across your operation today.' : 'Your delivery operation, at a glance.'}
        action={user.role !== 'DRIVER' && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => onNavigate('create-shipment')}>New shipment</Button>}
      />
      {error && <Box sx={{ mb: 3 }}><ErrorState message={error} retry={() => { setLoading(true); setError(''); void load() }} /></Box>}
      <Grid container spacing={2} className="metrics-grid">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <Grid key={metric.label} size={{ xs: 12, sm: 6, lg: user.role === 'COMPANY_ADMIN' ? 3 : 3 }}>
              <Card className="metric-card">
                <CardContent>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Box>
                      <Typography variant="body2" color="text.secondary">{metric.label}</Typography>
                      <Typography className="metric-number">{loading ? '—' : metric.value}</Typography>
                    </Box>
                    <Avatar className={`metric-icon ${metric.tone}`}><Icon fontSize="small" /></Avatar>
                  </Stack>
                  <Typography variant="caption" color="text.secondary">{metric.hint}</Typography>
                </CardContent>
              </Card>
            </Grid>
          )
        })}
      </Grid>

      <Card className="content-card" sx={{ mt: 3 }}>
        <Box className="card-heading">
          <Box>
            <Typography variant="h6">Recent shipments</Typography>
            <Typography variant="body2" color="text.secondary">A live view of your latest shipment activity.</Typography>
          </Box>
          <Button endIcon={<ArrowForwardRoundedIcon />} onClick={() => onNavigate('shipments')}>View all</Button>
        </Box>
        {shipments.length === 0 && !loading ? (
          <EmptyState title="No shipments yet" description="Your shipments will appear here as soon as your team creates the first one." action={user.role !== 'DRIVER' && <Button onClick={() => onNavigate('create-shipment')}>Create first shipment</Button>} />
        ) : (
          <Box className="table-scroll">
            <Table>
              <TableHead><TableRow><TableCell>Shipment</TableCell><TableCell>Customer</TableCell><TableCell>Route</TableCell><TableCell>Delivery date</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
              <TableBody>
                {shipments.slice(0, 5).map((shipment) => (
                  <TableRow key={shipment.id} hover tabIndex={0} aria-label={`Open shipment ${shipment.shipmentNumber}`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onNavigate(`shipment:${shipment.id}`) }} onClick={() => onNavigate(`shipment:${shipment.id}`)} className="clickable-row">
                    <TableCell><Typography sx={{ fontWeight: 700 }} variant="body2">{shipment.shipmentNumber}</Typography></TableCell>
                    <TableCell>{shipment.customerName}</TableCell>
                    <TableCell><Typography variant="body2" noWrap sx={{ maxWidth: 250 }}>{shipment.pickupAddress} → {shipment.deliveryAddress}</Typography></TableCell>
                    <TableCell>{formatDate(shipment.estimatedDeliveryDate)}</TableCell>
                    <TableCell><StatusChip status={shipment.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!loading && shipments.length > 0 && <Box className="table-footer"><Chip size="small" variant="outlined" label={`${shipments.length} recent shipments`} /></Box>}
          </Box>
        )}
      </Card>
    </Box>
  )
}

function getGreeting(): string {
  const hour = new Date().getHours()
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}
