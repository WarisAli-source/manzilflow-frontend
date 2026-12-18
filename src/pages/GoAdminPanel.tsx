import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogContentText, DialogTitle, MenuItem, Pagination, Snackbar, Stack, TextField, Typography,
} from '@mui/material'
import { api } from '../api'
import SoundToggle from '../components/SoundToggle'
import LiveMap, { type LiveMapPoint } from '../components/LiveMap'
import { goStatusLabels, goVehicleLabels, money, type GoDriverOption, type GoFare, type GoOrder } from '../go'
import { playSound, unlockAudio } from '../sound'
import { formatDateTime } from '../utils'
import { DataTable, ErrorState, SkeletonList, StatCard, useAsync, type Column } from '../ui'

type GoOrderPage = { content: GoOrder[]; totalPages: number; totalElements: number; number: number; size: number }

type GoStats = { total: number; open: number; active: number; delivered: number; cancelled: number; onlineDrivers: number; revenue: number; commission: number; cancellationRate: number; last24h: number }

function StatsRow({ token }: { token: string }) {
  const { data, error } = useAsync(() => api.raw<GoStats>('GET', '/platform/go/stats', undefined, token), [token])
  if (error && !data) return <ErrorState message={`Stats unavailable: ${error}`} />
  if (!data) return <SkeletonList rows={1} height={72} />
  const tiles: [string, string][] = [
    ['Waiting', String(data.open)], ['In progress', String(data.active)], ['Delivered', String(data.delivered)],
    ['Cancelled', `${(data.cancellationRate * 100).toFixed(0)}%`], ['Online drivers', String(data.onlineDrivers)],
    ['Last 24 h', String(data.last24h)], ['Revenue', money(data.revenue)], ['Commission', money(data.commission)],
  ]
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1.5 }}>
      {tiles.map(([label, value]) => <StatCard key={label} label={label} value={value} />)}
    </Box>
  )
}

type Promo = { id: number; code: string; percentOff: number; maxDiscount: number; active: boolean; expiresAt: string | null; usesLeft: number | null }

function Promos({ token }: { token: string }) {
  const { data, loading, error, reload } = useAsync(() => api.raw<Promo[]>('GET', '/platform/go/promos', undefined, token), [token])
  const [form, setForm] = useState({ code: '', percentOff: '10', maxDiscount: '50', usesLeft: '' })
  const [message, setMessage] = useState('')

  async function add() {
    setMessage('')
    try {
      await api.raw('POST', '/platform/go/promos', { code: form.code, percentOff: Number(form.percentOff), maxDiscount: Number(form.maxDiscount), usesLeft: form.usesLeft ? Number(form.usesLeft) : null }, token)
      setForm({ ...form, code: '' }); reload()
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not create the code') }
  }
  async function toggle(p: Promo) {
    try { await api.raw('POST', `/platform/go/promos/${p.id}/active`, { active: !p.active }, token); reload() } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not update') }
  }

  const columns: Column<Promo>[] = [
    { key: 'code', header: 'Code', sortValue: (p) => p.code, render: (p) => <b>{p.code}</b> },
    { key: 'off', header: 'Discount', render: (p) => `${p.percentOff}% up to ${money(p.maxDiscount)}` },
    { key: 'left', header: 'Uses left', render: (p) => (p.usesLeft ?? 'unlimited') },
    { key: 'state', header: 'State', render: (p) => <Chip size="small" color={p.active ? 'success' : 'default'} label={p.active ? 'Active' : 'Off'} /> },
    { key: 'act', header: '', render: (p) => <Button size="small" onClick={() => void toggle(p)}>{p.active ? 'Turn off' : 'Turn on'}</Button> },
  ]
  return (
    <Card><CardContent>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Promo codes</Typography>
      {(error || message) && <ErrorState message={message || error} onRetry={reload} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ my: 1 }}>
        <TextField size="small" label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        <TextField size="small" label="% off" type="number" value={form.percentOff} onChange={(e) => setForm({ ...form, percentOff: e.target.value })} />
        <TextField size="small" label="Max ₹ off" type="number" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} />
        <TextField size="small" label="Total uses (optional)" type="number" value={form.usesLeft} onChange={(e) => setForm({ ...form, usesLeft: e.target.value })} />
        <Button variant="contained" disabled={form.code.length < 3} onClick={() => void add()}>Create</Button>
      </Stack>
      <DataTable columns={columns} rows={data ?? []} rowKey={(p) => p.id} loading={loading} emptyTitle="No promo codes yet" dense />
    </CardContent></Card>
  )
}

type TestPoint = { orderId: number; status: string; pickupAddress: string; dropAddress: string; pickupLat: number; pickupLng: number; dropLat: number; dropLng: number }
type DriverState = { latitude: number | null; longitude: number | null; pinned: boolean; activeOrder: TestPoint | null; openRequests: TestPoint[] }
type Suggestion = { label: string; lat: number; lng: number }

const KM_PER_DEG_LAT = 111.32
const shortAddress = (text: string) => text.split(',').slice(0, 2).join(',').trim()

/** A point `km` away from `from`, on the straight line toward `to` (fine for the short distances used here). */
function along(from: { lat: number; lng: number }, to: { lat: number; lng: number }, km: number) {
  const dLat = (to.lat - from.lat) * KM_PER_DEG_LAT
  const dLng = (to.lng - from.lng) * KM_PER_DEG_LAT * Math.cos((from.lat * Math.PI) / 180)
  const total = Math.hypot(dLat, dLng)
  if (total < 0.001) return from
  const t = Math.min(1, km / total)
  return { lat: from.lat + (to.lat - from.lat) * t, lng: from.lng + (to.lng - from.lng) * t }
}

/** Suggestions that depend on where the driver is now and what job they are on. */
function buildSuggestions(state: DriverState | null): Suggestion[] {
  if (!state) return []
  const out: Suggestion[] = []
  const here = state.latitude != null && state.longitude != null ? { lat: state.latitude, lng: state.longitude } : null
  const job = state.activeOrder
  if (job) {
    const pickup = { lat: job.pickupLat, lng: job.pickupLng }
    const drop = { lat: job.dropLat, lng: job.dropLng }
    if (job.status === 'ASSIGNED') {
      out.push({ label: `Pickup of #${job.orderId} · ${shortAddress(job.pickupAddress)}`, ...pickup })
      const near = along(pickup, drop, 0.3)
      out.push({ label: 'Just after pickup', ...near })
    }
    const from = job.status === 'ASSIGNED' ? pickup : (here ?? pickup)
    for (const km of [10, 5, 3, 2, 1.5, 0.5]) {
      const point = along(drop, from, km)
      out.push({ label: `${km} km before drop`, ...point })
    }
    out.push({ label: `Drop of #${job.orderId} · ${shortAddress(job.dropAddress)}`, ...drop })
  } else {
    for (const r of state.openRequests) out.push({ label: `Pickup of #${r.orderId} · ${shortAddress(r.pickupAddress)}`, lat: r.pickupLat, lng: r.pickupLng })
    if (here) {
      const dLat = 2 / KM_PER_DEG_LAT
      const dLng = 2 / (KM_PER_DEG_LAT * Math.cos((here.lat * Math.PI) / 180))
      out.push({ label: '2 km north', lat: here.lat + dLat, lng: here.lng }, { label: '2 km south', lat: here.lat - dLat, lng: here.lng },
        { label: '2 km east', lat: here.lat, lng: here.lng + dLng }, { label: '2 km west', lat: here.lat, lng: here.lng - dLng })
    }
  }
  return out.map((p) => ({ ...p, lat: Number(p.lat.toFixed(5)), lng: Number(p.lng.toFixed(5)) }))
}

/** Only shown when the backend has GO_TEST_TOOLS_ENABLED=true. Moves a driver without travelling. */
function TestTools({ token, drivers }: { token: string; drivers: GoDriverOption[] }) {
  const { data } = useAsync(() => api.raw<{ enabled: boolean }>('GET', '/platform/go/test-tools', undefined, token), [token])
  const [driverId, setDriverId] = useState('')
  const [lat, setLat] = useState('26.8467')
  const [lng, setLng] = useState('80.9462')
  const [note, setNote] = useState('')
  const { data: state, reload: reloadState } = useAsync(() => (driverId ? api.raw<DriverState>('GET', `/platform/go/test-tools/drivers/${driverId}`, undefined, token) : Promise.resolve(null)), [driverId, token])
  if (!data?.enabled) return null
  const suggestions = buildSuggestions(state)

  async function run(path: string, body?: unknown, done = 'Done') {
    setNote('')
    try { await api.raw('POST', `/platform/go/test-tools/drivers/${driverId}/${path}`, body ?? {}, token); setNote(done); reloadState() } catch (e) { setNote(e instanceof Error ? e.message : 'Failed') }
  }

  return (
    <Card variant="outlined"><CardContent>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Test tools: set driver location</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Fixes the driver's location so you can test pickup and delivery without travelling. The driver's real GPS is ignored until you release it. Turn this off in production.</Typography>
      <Stack spacing={1.5}>
        <TextField select size="small" label="Driver" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
          {drivers.map((d) => <MenuItem key={d.id} value={String(d.id)}>{d.name} · {d.phoneNumber}</MenuItem>)}
        </TextField>
        {driverId && state && (
          <Typography variant="caption" color="text.secondary">
            {state.latitude != null ? `Driver is at ${state.latitude}, ${state.longitude}${state.pinned ? ' (fixed by test tool)' : ''}.` : 'This driver has no known location yet. Set one below.'}
            {state.activeOrder ? ` On order #${state.activeOrder.orderId} (${state.activeOrder.status.toLowerCase().replace('_', ' ')}).` : ' No active job.'}
          </Typography>
        )}
        {!driverId && <Typography variant="caption" color="text.secondary">Pick a driver to see suggestions near them.</Typography>}
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {suggestions.map((sug) => <Chip key={sug.label} label={sug.label} clickable variant="outlined" onClick={() => { setLat(String(sug.lat)); setLng(String(sug.lng)) }} />)}
        </Stack>
        <Stack direction="row" spacing={1}>
          <TextField size="small" label="Latitude" value={lat} onChange={(e) => setLat(e.target.value)} />
          <TextField size="small" label="Longitude" value={lng} onChange={(e) => setLng(e.target.value)} />
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button variant="contained" disabled={!driverId} onClick={() => void run('location', { latitude: Number(lat), longitude: Number(lng) }, `Driver moved to ${lat}, ${lng}`)}>Set location</Button>
          <Button disabled={!driverId} onClick={() => void run('location/release', {}, 'Using the driver\'s real GPS again')}>Use real GPS</Button>
        </Stack>
        {note && <Alert severity="info">{note}</Alert>}
      </Stack>
    </CardContent></Card>
  )
}

function exportOrdersCsv(orders: GoOrder[]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = [['id', 'status', 'vehicle', 'pickup', 'drop', 'km', 'fare', 'driver', 'created'], ...orders.map((o) => [o.id, o.status, o.vehicleType, o.pickupAddress, o.dropAddress, o.distanceKm, o.fare, o.driverName ?? '', o.createdAt])]
  const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'go-orders.csv'; a.click()
  URL.revokeObjectURL(url)
}

function Fares({ token }: { token: string }) {
  const [fares, setFares] = useState<GoFare[]>([])
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<GoFare[]>('GET', '/platform/go/fares', undefined, token).then(setFares).catch((e) => setError(e.message)) }, [token])
  useEffect(() => { load() }, [load])

  function edit(vehicleType: string, key: 'baseFare' | 'perKm' | 'minFare' | 'commissionPct', value: string) {
    setFares((list) => list.map((fare) => fare.vehicleType === vehicleType ? { ...fare, [key]: Number(value) } : fare))
  }
  async function save(fare: GoFare) {
    setError('')
    try {
      await api.raw('PUT', `/platform/go/fares/${fare.vehicleType}`, { baseFare: fare.baseFare, perKm: fare.perKm, minFare: fare.minFare, commissionPct: fare.commissionPct }, token)
      playSound('success')
      load()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not save')
    }
  }
  return (
    <Card><CardContent>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Fare rules (fare = max(minimum, base + per km × distance))</Typography>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {fares.map((fare) => (
        <Stack key={fare.vehicleType} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1, alignItems: { sm: 'center' } }}>
          <Typography sx={{ width: 110, fontWeight: 600 }}>{goVehicleLabels[fare.vehicleType] ?? fare.vehicleType}</Typography>
          <TextField size="small" type="number" label="Base ₹" value={fare.baseFare} onChange={(e) => edit(fare.vehicleType, 'baseFare', e.target.value)} />
          <TextField size="small" type="number" label="Per km ₹" value={fare.perKm} onChange={(e) => edit(fare.vehicleType, 'perKm', e.target.value)} />
          <TextField size="small" type="number" label="Minimum ₹" value={fare.minFare} onChange={(e) => edit(fare.vehicleType, 'minFare', e.target.value)} />
          <TextField size="small" type="number" label="Commission %" value={fare.commissionPct} onChange={(e) => edit(fare.vehicleType, 'commissionPct', e.target.value)} />
          <Button variant="outlined" onClick={() => void save(fare)}>Save</Button>
        </Stack>
      ))}
    </CardContent></Card>
  )
}

function driverOptionLabel(driver: GoDriverOption, currentDriverId: number | null | undefined): string {
  const parts = [driver.name, driver.phoneNumber, driver.company]
  if (driver.vehicleType) parts.push(goVehicleLabels[driver.vehicleType] ?? driver.vehicleType)
  if (driver.online !== undefined) parts.push(driver.online ? 'online' : 'offline')
  if (driver.busy) parts.push('busy')
  if (currentDriverId != null && driver.id === currentDriverId) parts.push('current driver')
  return parts.join(' · ')
}

function OrderRow({ order, drivers, driversError, token, onChange }: {
  order: GoOrder
  drivers: GoDriverOption[]
  driversError: string
  token: string
  onChange: () => void
}) {
  const [driverId, setDriverId] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState<'assign' | 'cancel' | null>(null)
  const [confirmReassign, setConfirmReassign] = useState(false)
  const open = order.status === 'REQUESTED' || order.status === 'ASSIGNED' || order.status === 'PICKED_UP'
  const isReassign = Boolean(order.driverName)
  const chosenDriver = drivers.find((driver) => String(driver.id) === driverId)

  async function assign() {
    setConfirmReassign(false)
    setError('')
    setFeedback('')
    setBusy('assign')
    void unlockAudio()
    try {
      await api.raw('POST', `/platform/go/orders/${order.id}/assign`, { driverId: Number(driverId) }, token)
      playSound('success')
      setFeedback(isReassign
        ? `Order #${order.id} reassigned to ${chosenDriver?.name ?? 'the new driver'}.`
        : `Order #${order.id} assigned to ${chosenDriver?.name ?? 'the driver'}.`)
      setDriverId('')
      onChange()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not assign')
    } finally {
      setBusy(null)
    }
  }

  function requestAssign() {
    // Reassigning after pickup is disruptive: the parcel is physically with
    // the current driver and the delivery code changes, so confirm first.
    if (order.status === 'PICKED_UP' && isReassign) setConfirmReassign(true)
    else void assign()
  }

  async function cancel() {
    const reason = window.prompt('Reason for cancelling this order?')
    if (reason === null) return
    setError('')
    setFeedback('')
    setBusy('cancel')
    void unlockAudio()
    try {
      await api.raw('POST', `/platform/go/orders/${order.id}/cancel`, { reason }, token)
      playSound('cancelled')
      setFeedback(`Order #${order.id} cancelled.`)
      onChange()
    } catch (e) {
      playSound('error')
      setError(e instanceof Error ? e.message : 'Could not cancel')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card variant="outlined" sx={{ mb: 1.5 }}><CardContent>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 700 }}>#{order.id} · {goVehicleLabels[order.vehicleType] ?? order.vehicleType} · {money(order.fare)} · {order.distanceKm} km</Typography>
        <Chip size="small" color={order.status === 'REQUESTED' ? 'warning' : order.status === 'DELIVERED' ? 'success' : 'default'} label={goStatusLabels[order.status]} />
      </Stack>
      <Typography variant="body2">{order.pickupAddress} → {order.dropAddress}</Typography>
      <Typography variant="body2" color="text.secondary">Customer {order.customerPhone} · receiver {order.receiverName} {order.receiverPhone} · {formatDateTime(order.createdAt)}{order.driverName ? ` · driver ${order.driverName}` : ''}</Typography>
      {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
      {feedback && <Alert severity="success" sx={{ mt: 1 }} onClose={() => setFeedback('')}>{feedback}</Alert>}
      {open && (
        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap' }}>
          <TextField
            select
            size="small"
            label={isReassign ? 'Reassign driver' : 'Assign driver'}
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            disabled={busy !== null || drivers.length === 0}
            helperText={driversError ? 'Driver list failed to load — retry above.' : drivers.length === 0 ? 'No drivers available.' : undefined}
            sx={{ minWidth: 300 }}
          >
            {drivers.map((driver) => (
              <MenuItem
                key={driver.id}
                value={String(driver.id)}
                disabled={order.driverId != null && driver.id === order.driverId}
              >
                {driverOptionLabel(driver, order.driverId)}
              </MenuItem>
            ))}
          </TextField>
          <Button variant="contained" disabled={!driverId || busy !== null} onClick={requestAssign}>
            {busy === 'assign' ? <CircularProgress size={20} color="inherit" /> : isReassign ? 'Reassign' : 'Assign'}
          </Button>
          <Button color="error" disabled={busy !== null} onClick={() => void cancel()}>
            {busy === 'cancel' ? <CircularProgress size={20} color="inherit" /> : 'Cancel order'}
          </Button>
        </Stack>
      )}
      <Dialog open={confirmReassign} onClose={() => setConfirmReassign(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Reassign a picked-up order?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Order #{order.id} has already been picked up, so the parcel is physically with{' '}
            <b>{order.driverName}</b>. Reassigning to <b>{chosenDriver?.name ?? 'another driver'}</b> changes
            the delivery code, and the new driver will need to collect the parcel from{' '}
            {order.driverName} before delivering it. Make sure both drivers know about the handover.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button variant="outlined" onClick={() => setConfirmReassign(false)}>Keep current driver</Button>
          <Button variant="contained" color="warning" onClick={() => void assign()}>Reassign anyway</Button>
        </DialogActions>
      </Dialog>
    </CardContent></Card>
  )
}

export default function GoAdminPanel({ token }: { token: string }) {
  const [orders, setOrders] = useState<GoOrder[]>([])
  const [orderPage, setOrderPage] = useState(0)
  const [orderTotalPages, setOrderTotalPages] = useState(0)
  const [orderTotal, setOrderTotal] = useState(0)
  const [drivers, setDrivers] = useState<GoDriverOption[]>([])
  const [error, setError] = useState('')
  const [driversError, setDriversError] = useState('')
  const [newOrderNotice, setNewOrderNotice] = useState('')
  const knownRequestedIds = useRef<Set<number> | null>(null)

  const loadOrders = useCallback(() => {
    api.raw<GoOrderPage>('GET', `/platform/go/orders/page?page=${orderPage}&size=20`, undefined, token)
      .then((result) => {
        const list = result.content
        setOrders(list)
        setOrderTotalPages(result.totalPages)
        setOrderTotal(result.totalElements)
        const requested = list.filter((order) => order.status === 'REQUESTED')
        if (knownRequestedIds.current === null) {
          // First load is a silent baseline: orders already waiting don't ring.
          knownRequestedIds.current = new Set(requested.map((order) => order.id))
        } else {
          const fresh = requested.filter((order) => !knownRequestedIds.current?.has(order.id))
          if (fresh.length > 0) {
            playSound('newRequest')
            setNewOrderNotice(fresh.length === 1
              ? `New Go order #${fresh[0].id} is waiting for a driver.`
              : `${fresh.length} new Go orders are waiting for a driver.`)
          }
          knownRequestedIds.current = new Set(requested.map((order) => order.id))
        }
      })
      .catch((e) => setError(e.message))
  }, [token, orderPage])

  const onlineDriverPoints = useMemo<LiveMapPoint[]>(() => drivers.filter((d) => d.online && d.latitude != null && d.longitude != null).map((d) => ({ id: 'go-driver-' + d.id, title: d.name, subtitle: d.company + ' · ' + (d.busy ? 'On a delivery' : 'Available'), latitude: d.latitude!, longitude: d.longitude!, recordedAt: d.locationAt ?? undefined, stale: !d.locationAt || Date.now() - new Date(d.locationAt).getTime() > 120000 })), [drivers])

  const loadDrivers = useCallback(() => {
    api.raw<GoDriverOption[]>('GET', '/platform/go/drivers', undefined, token)
      .then((list) => {
        setDrivers(list)
        setDriversError('')
      })
      .catch((e) => setDriversError(e instanceof Error ? e.message : 'Could not load drivers.'))
  }, [token])

  const load = useCallback(() => {
    loadOrders()
    loadDrivers()
  }, [loadOrders, loadDrivers])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 8000)
    return () => window.clearInterval(timer)
  }, [load])

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>ManzilFlow Go orders</Typography>
        <SoundToggle />
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {driversError && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={loadDrivers}>Retry</Button>}
        >
          Could not load the driver list, so assigning is unavailable: {driversError}
        </Alert>
      )}
      <StatsRow token={token} />
      <Fares token={token} />
      <Promos token={token} />
      <TestTools token={token} drivers={drivers} />
      <Card><CardContent><Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}><Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Live online drivers</Typography><Chip size="small" label={onlineDriverPoints.length + ' with GPS'} /></Stack><LiveMap points={onlineDriverPoints} height={360} /></CardContent></Card>
      <Box>
        <Button size="small" sx={{ float: 'right' }} onClick={() => exportOrdersCsv(orders)}>Export CSV</Button>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Orders ({orderTotal} total · {orders.filter((o) => o.status === 'REQUESTED').length} waiting on this page)</Typography>
        {orders.length === 0 && <Typography color="text.secondary">No Go orders yet.</Typography>}
        {orders.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            drivers={drivers}
            driversError={driversError}
            token={token}
            onChange={load}
          />
        ))}
        {orderTotalPages > 1 && <Stack direction="row" spacing={2} alignItems="center" justifyContent="flex-end" sx={{ mt: 2 }}><Typography variant="caption" color="text.secondary">Page {orderPage + 1} of {orderTotalPages}</Typography><Pagination count={orderTotalPages} page={orderPage + 1} onChange={(_, value) => setOrderPage(value - 1)} size="small" color="primary" /></Stack>}
      </Box>
      <Snackbar
        open={Boolean(newOrderNotice)}
        autoHideDuration={8000}
        onClose={() => setNewOrderNotice('')}
        message={newOrderNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Stack>
  )
}
