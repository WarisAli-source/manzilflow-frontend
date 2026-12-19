import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { CodTab, LabelsTab, NdrTab, RateCardsTab } from './OpsTabs'
import {
  Alert, Box, Button, Card, CardContent, Rating, Stack, Tab, Table, TableBody, TableCell, TableHead,
  TableRow, Tabs, TextField, Typography,
} from '@mui/material'
import { api, ApiError } from '../api'
import type { AuthUser } from '../types'
import { PageHeader, LoadingState } from '../components/common'
import { t } from '../i18n'

type Row = Record<string, string | number | boolean | null>
type Field = { key: string; label: string; type?: string }

const money = (value: unknown) => Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })

function useList(path: string, token: string) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try { setRows(await api.raw<Row[]>('GET', path, undefined, token)); setError('') }
    catch (caught) { setError(caught instanceof ApiError ? caught.message : 'Unable to load.') }
  }, [path, token])
  useEffect(() => { void Promise.resolve().then(load) }, [load])
  return { rows, error, load }
}

function DataTable({ columns, rows }: { columns: { key: string; label: string; format?: (row: Row) => ReactNode }[]; rows: Row[] }) {
  if (!rows.length) return <Typography color="text.secondary" sx={{ py: 2 }}>Nothing here yet.</Typography>
  return <Box sx={{ overflowX: 'auto' }}><Table size="small"><TableHead><TableRow>{columns.map((c) => <TableCell key={c.key}>{c.label}</TableCell>)}</TableRow></TableHead>
    <TableBody>{rows.map((row, index) => <TableRow key={String(row.id ?? index)}>{columns.map((c) => <TableCell key={c.key}>{c.format ? c.format(row) : String(row[c.key] ?? '')}</TableCell>)}</TableRow>)}</TableBody></Table></Box>
}

function AddForm({ fields, onSubmit, label = 'Add' }: { fields: Field[]; onSubmit: (values: Record<string, string>) => Promise<void>; label?: string }) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <Stack component="form" direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }} onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try { await onSubmit(values); setValues({}) } catch (caught) { setError(caught instanceof ApiError ? caught.message : 'Unable to save.') } finally { setBusy(false) }
  }}>
    {fields.map((f) => <TextField key={f.key} size="small" label={f.label} type={f.type} required={!f.label.includes('(optional)')} value={values[f.key] ?? ''}
      slotProps={f.type === 'date' ? { inputLabel: { shrink: true } } : undefined} onChange={(e) => setValues((c) => ({ ...c, [f.key]: e.target.value }))} />)}
    <Button type="submit" variant="contained" disabled={busy}>{t(label)}</Button>
    {error && <Alert severity="error">{error}</Alert>}
  </Stack>
}

function Panel({ rows, error, children }: { rows: Row[] | null; error: string; children: (rows: Row[]) => ReactNode }) {
  if (error) return <Alert severity="error">{error}</Alert>
  return rows ? <>{children(rows)}</> : <LoadingState label="Loading…" />
}

function AddressBook({ token }: { token: string }) {
  const { rows, error, load } = useList('/contacts', token)
  return <Panel rows={rows} error={error}>{(data) => <>
    <AddForm fields={[{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone (+91…)' }, { key: 'pickupAddress', label: 'Pickup address (optional)' },
      { key: 'deliveryAddress', label: 'Delivery address (optional)' }, { key: 'creditLimit', label: 'Credit limit (optional)', type: 'number' }]}
      onSubmit={async (v) => { await api.raw('POST', '/contacts', { ...v, creditLimit: v.creditLimit ? Number(v.creditLimit) : null }, token); await load() }} />
    <DataTable rows={data} columns={[{ key: 'name', label: 'Name' }, { key: 'phone', label: 'Phone' }, { key: 'deliveryAddress', label: 'Delivery address' }, { key: 'creditLimit', label: 'Credit limit' },
      { key: 'x', label: '', format: (r) => <Button size="small" color="error" onClick={async () => { await api.raw('DELETE', `/contacts/${r.id}`, undefined, token); await load() }}>Remove</Button> }]} />
  </>}</Panel>
}

function FleetCosts({ token }: { token: string }) {
  const costs = useList('/expenses', token)
  const profit = useList('/fleet/profit', token)
  return <Panel rows={costs.rows} error={costs.error}>{(data) => <>
    <AddForm fields={[{ key: 'vehicleId', label: 'Vehicle id', type: 'number' }, { key: 'type', label: 'Type (FUEL/SERVICE/TOLL/OTHER)' }, { key: 'amount', label: 'Amount', type: 'number' }, { key: 'date', label: 'Date', type: 'date' }]}
      onSubmit={async (v) => { await api.raw('POST', '/expenses', { ...v, vehicleId: Number(v.vehicleId), amount: Number(v.amount) }, token); await costs.load(); await profit.load() }} />
    <Typography variant="subtitle2" sx={{ mb: 1 }}>Profit per vehicle</Typography>
    <DataTable rows={profit.rows ?? []} columns={[{ key: 'vehicleId', label: 'Vehicle id' }, { key: 'vehicleNumber', label: 'Vehicle' }, { key: 'revenue', label: 'Revenue', format: (r) => money(r.revenue) },
      { key: 'expenses', label: 'Costs', format: (r) => money(r.expenses) }, { key: 'profit', label: 'Profit', format: (r) => money(r.profit) }]} />
    <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>Recent costs</Typography>
    <DataTable rows={data} columns={[{ key: 'date', label: 'Date' }, { key: 'vehicleNumber', label: 'Vehicle' }, { key: 'type', label: 'Type' }, { key: 'amount', label: 'Amount', format: (r) => money(r.amount) }]} />
  </>}</Panel>
}

function ClaimsTab({ token, admin }: { token: string; admin: boolean }) {
  const { rows, error, load } = useList('/claims', token)
  const decide = async (id: unknown, status: string) => {
    const approvedAmount = status === 'APPROVED' ? Number(window.prompt('Approved amount?') ?? 0) : undefined
    await api.raw('PATCH', `/claims/${id}`, { status, approvedAmount }, token); await load()
  }
  return <Panel rows={rows} error={error}>{(data) => <>
    <AddForm fields={[{ key: 'shipmentId', label: 'Shipment id', type: 'number' }, { key: 'type', label: 'DAMAGE or LOSS' }, { key: 'description', label: 'What happened' }, { key: 'claimedAmount', label: 'Amount', type: 'number' }]}
      onSubmit={async (v) => { await api.raw('POST', '/claims', { ...v, shipmentId: Number(v.shipmentId), claimedAmount: Number(v.claimedAmount) }, token); await load() }} />
    <Typography variant="caption" color="text.secondary">Add photos by uploading a "Claim photo" document on the shipment page.</Typography>
    <DataTable rows={data} columns={[{ key: 'shipmentNumber', label: 'Shipment' }, { key: 'type', label: 'Type' }, { key: 'description', label: 'Details' }, { key: 'claimedAmount', label: 'Claimed', format: (r) => money(r.claimedAmount) },
      { key: 'approvedAmount', label: 'Approved', format: (r) => r.approvedAmount == null ? '—' : money(r.approvedAmount) }, { key: 'status', label: 'Status' },
      { key: 'x', label: '', format: (r) => admin && (r.status === 'OPEN' ? <Stack direction="row"><Button size="small" onClick={() => void decide(r.id, 'APPROVED')}>Approve</Button><Button size="small" color="error" onClick={() => void decide(r.id, 'REJECTED')}>Reject</Button></Stack>
        : r.status === 'APPROVED' ? <Button size="small" onClick={() => void decide(r.id, 'REFUNDED')}>Mark refunded</Button> : null) }]} />
  </>}</Panel>
}

function MonthTab({ token, path, columns, extra }: { token: string; path: string; columns: { key: string; label: string; format?: (row: Row) => ReactNode }[]; extra?: ReactNode }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const { rows, error } = useList(`${path}?month=${month}`, token)
  return <><Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center' }}><TextField size="small" type="month" label="Month" value={month} onChange={(e) => setMonth(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />{extra}</Stack>
    <Panel rows={rows} error={error}>{(data) => <DataTable rows={data} columns={columns} />}</Panel></>
}

function Reminders({ token }: { token: string }) {
  const { rows, error } = useList('/expiries?days=60', token)
  return <Panel rows={rows} error={error}>{(data) => data.length ? <Stack spacing={1}>{data.map((r) => <Alert key={`${r.kind}${r.id}`} severity={Number(r.daysLeft) < 0 ? 'error' : Number(r.daysLeft) <= 7 ? 'warning' : 'info'}>
    {String(r.name)} — {String(r.field).toLowerCase()} {Number(r.daysLeft) < 0 ? `expired ${-Number(r.daysLeft)} day(s) ago` : `expires in ${r.daysLeft} day(s)`} ({String(r.date)})</Alert>)}</Stack>
    : <Alert severity="success">All licences and insurance are valid for the next 60 days.</Alert>}</Panel>
}

function ImportExport({ token, admin }: { token: string; admin: boolean }) {
  const [message, setMessage] = useState('')
  async function download(kind: string) {
    try {
      const url = URL.createObjectURL(await api.exportCsv(kind, token))
      const link = document.createElement('a'); link.href = url; link.download = `${kind}.csv`; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (caught) { setMessage(caught instanceof ApiError ? caught.message : 'Download failed.') }
  }
  async function upload(kind: string, file: File | undefined) {
    if (!file) return
    try {
      const result = await api.importCsv(kind, file, token)
      setMessage(`Imported ${result.imported} row(s). ${result.errors.join(' ')}`)
    } catch (caught) { setMessage(caught instanceof ApiError ? caught.message : 'Import failed.') }
  }
  return <Stack spacing={2}>
    {message && <Alert severity="info">{message}</Alert>}
    <Typography variant="subtitle2">Download (opens in Excel)</Typography>
    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>{['shipments', 'drivers', 'vehicles', 'invoices'].map((k) => <Button key={k} variant="outlined" onClick={() => void download(k)}>{k}</Button>)}</Stack>
    {admin && <>
      <Typography variant="subtitle2">Bulk upload (CSV, first row is the header)</Typography>
      <Typography variant="body2" color="text.secondary">Drivers: code, first name, last name, phone, licence number, licence expiry (yyyy-mm-dd). Vehicles: number, type, capacity, registration, insurance expiry (yyyy-mm-dd).</Typography>
      <Stack direction="row" spacing={1}>
        <Button component="label" variant="outlined">Upload drivers<input hidden type="file" accept=".csv" onChange={(e) => void upload('drivers', e.target.files?.[0])} /></Button>
        <Button component="label" variant="outlined">Upload vehicles<input hidden type="file" accept=".csv" onChange={(e) => void upload('vehicles', e.target.files?.[0])} /></Button>
      </Stack></>}
  </Stack>
}

function Branding({ token }: { token: string }) {
  const [color, setColor] = useState('#3458d4')
  const [message, setMessage] = useState('')
  const fail = (caught: unknown) => setMessage(caught instanceof ApiError ? caught.message : 'Could not save.')
  return <Stack spacing={2} sx={{ maxWidth: 420 }}>
    {message && <Alert severity="info">{message}</Alert>}
    <Typography variant="body2" color="text.secondary">Your logo and colour appear on invoices and on the tracking page your customers see.</Typography>
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <input type="color" aria-label="Brand colour" value={color} onChange={(e) => setColor(e.target.value)} />
      <Button variant="contained" onClick={() => api.raw('PUT', '/company/branding', { brandColor: color }, token).then(() => setMessage('Colour saved.')).catch(fail)}>Save colour</Button>
    </Stack>
    <Button component="label" variant="outlined">Upload logo (PNG or JPG)<input hidden type="file" accept="image/png,image/jpeg" onChange={(e) => { const file = e.target.files?.[0]; if (file) api.uploadLogo(file, token).then(() => setMessage('Logo saved.')).catch(fail) }} /></Button>
  </Stack>
}

export function RatingsPanel({ token }: { token: string }) {
  const { rows, error } = useList('/ratings', token)
  return <Panel rows={rows} error={error}>{(data) => <DataTable rows={data} columns={[{ key: 'driverName', label: 'Driver' }, { key: 'ratings', label: 'Ratings' },
    { key: 'averageDriverStars', label: 'Driver', format: (r) => <Rating readOnly size="small" precision={0.1} value={Number(r.averageDriverStars)} /> },
    { key: 'averageDeliveryStars', label: 'Delivery', format: (r) => <Rating readOnly size="small" precision={0.1} value={Number(r.averageDeliveryStars)} /> }]} />}</Panel>
}

export default function GrowthPage({ user }: { user: AuthUser }) {
  const admin = user.role === 'COMPANY_ADMIN'
  const tabs = ['Reminders', 'Address book', 'Fleet costs', 'Claims', 'Statements', 'Earnings', 'Ratings', 'Import / export', 'Branding', 'Failed deliveries', 'COD ledger', 'Rate cards', 'Labels']
  const [tab, setTabState] = useState(() => { try { return Math.min(Number(sessionStorage.getItem('manzilflow.growthTab') ?? 0) || 0, 12) } catch { return 0 } })
  const setTab = (value: number) => { setTabState(value); try { sessionStorage.setItem('manzilflow.growthTab', String(value)) } catch { /* ignore */ } }
  const token = user.accessToken
  const content = [
    <Reminders token={token} />, <AddressBook token={token} />, <FleetCosts token={token} />, <ClaimsTab token={token} admin={admin} />,
    <MonthTab token={token} path="/statements" columns={[{ key: 'customerName', label: 'Customer' }, { key: 'customerPhone', label: 'Phone' }, { key: 'invoices', label: 'Invoices' }, { key: 'billed', label: 'Billed', format: (r) => money(r.billed) },
      { key: 'balance', label: 'Balance', format: (r) => money(r.balance) }, { key: 'creditLimit', label: 'Credit limit', format: (r) => r.creditLimit == null ? '—' : money(r.creditLimit) }, { key: 'overLimit', label: '', format: (r) => r.overLimit ? <Typography color="error" variant="caption">Over limit</Typography> : null }]} />,
    <MonthTab token={token} path="/earnings" columns={[{ key: 'driverName', label: 'Driver' }, { key: 'shifts', label: 'Shifts' }, { key: 'hoursWorked', label: 'Hours' }, { key: 'deliveredTrips', label: 'Trips' }, { key: 'earnings', label: 'Earnings', format: (r) => money(r.earnings) }]}
      extra={admin && <Button size="small" onClick={async () => { const rate = window.prompt('Pay per delivered trip?'); if (rate) await api.raw('PUT', '/earnings/rate', { rate: Number(rate) }, token) }}>Set pay per trip</Button>} />,
    <RatingsPanel token={token} />, <ImportExport token={token} admin={admin} />, <Branding token={token} />,
    <NdrTab token={token} />, <CodTab token={token} />, <RateCardsTab token={token} admin={admin} />, <LabelsTab token={token} />,
  ]
  return <Box>
    <PageHeader title={t('Business tools')} description="Everyday tools beyond shipments." />
    <Card><CardContent>
      <Tabs value={tab} onChange={(_, value: number) => setTab(value)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2 }}>{tabs.map((name) => <Tab key={name} label={t(name)} />)}</Tabs>
      {content[tab]}
    </CardContent></Card>
  </Box>
}
