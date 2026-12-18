import { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Card, CardActionArea, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Tab, Tabs, TextField, Typography } from '@mui/material'
import { api } from '../api'
import { money } from '../go'
import { LoadingBlock } from '../ui'
import { formatDateTime } from '../utils'

interface AppRow { id: number; status: string; fullName: string; email: string; phoneNumber: string; city?: string; vehicleType?: string; vehicleNumber?: string; createdAt: string; submittedAt?: string }
interface AppDoc { type: string; originalName?: string; contentType?: string }
interface AppDetail extends AppRow {
  reviewNote?: string; dateOfBirth?: string; vehicleModel?: string; licenseNumber?: string; licenseExpiry?: string; idProofType?: string; idProofNumber?: string
  payoutUpi?: string; payoutAccountName?: string; payoutAccountNumber?: string; payoutIfsc?: string; reviewedBy?: string; reviewedAt?: string; driverId?: number; documents: AppDoc[]
}
interface OrderRow { id: number; status: string; vehicleType: string; pickupAddress: string; dropAddress: string; fare: number; driverName?: string; rating?: number; createdAt: string }
interface Settlement { id: number; amount: number; reference?: string; note?: string; createdAt: string }
interface Activity { trips: number; delivered: number; cancelled: number; earnings: number; averageRating?: number; ratings: number; lastTripAt?: string; recent: OrderRow[]; commission: number; settled: number; due: number; settlements: Settlement[] }
interface CustomerRow { id: number; phoneNumber: string; email?: string; name?: string; active: boolean; orders: number; delivered: number; spent: number; joinedAt: string }

const docLabels: Record<string, string> = { LICENSE: 'Driving licence', RC: 'Vehicle RC', ID_PROOF: 'ID proof', SELFIE: 'Selfie', VEHICLE: 'Vehicle photo' }
const statusColor = (s: string) => (s === 'APPROVED' ? 'success' : s === 'SUBMITTED' ? 'primary' : s === 'REJECTED' || s === 'SUSPENDED' ? 'error' : s === 'NEEDS_CHANGES' ? 'warning' : 'default') as 'success' | 'primary' | 'error' | 'warning' | 'default'
const label = (s: string) => s.replaceAll('_', ' ').toLowerCase()
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

function Field({ name, value }: { name: string; value?: string | number | null }) {
  return <Box><Typography variant="caption" color="text.secondary">{name}</Typography><Typography variant="body2">{value ?? '–'}</Typography></Box>
}

function OrderList({ rows }: { rows: OrderRow[] }) {
  if (rows.length === 0) return <Typography color="text.secondary">No orders yet.</Typography>
  return <>{rows.map((o) => <Typography key={o.id} variant="body2" sx={{ py: 0.5 }}>#{o.id} · {label(o.status)} · {money(o.fare)} · {o.pickupAddress.split(',')[0]} → {o.dropAddress.split(',')[0]}{o.driverName ? ` · ${o.driverName}` : ''}{o.rating ? ` · ${o.rating}★` : ''} · {formatDateTime(o.createdAt)}</Typography>)}</>
}

function ApplicationDialog({ id, token, onClose, onChanged }: { id: number; token: string; onClose: () => void; onChanged: () => void }) {
  const [app, setApp] = useState<AppDetail | null>(null)
  const [activity, setActivity] = useState<Activity | null>(null)
  const [preview, setPreview] = useState<{ type: string; url: string; pdf: boolean } | null>(null)
  const [note, setNote] = useState<'reject' | 'request-changes' | null>(null)
  const [noteText, setNoteText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [payAmount, setPayAmount] = useState('')
  const [payRef, setPayRef] = useState('')

  const load = useCallback(() => {
    api.raw<AppDetail>('GET', `/platform/go/driver-applications/${id}`, undefined, token).then((a) => {
      setApp(a)
      if (a.driverId) api.raw<Activity>('GET', `/platform/go/driver-applications/${id}/activity`, undefined, token).then(setActivity).catch(() => undefined)
    }).catch((e) => setError(errText(e)))
  }, [id, token])
  useEffect(() => { load() }, [load])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])

  async function act(action: string, body?: unknown) {
    setError(''); setBusy(true)
    try { setApp(await api.raw<AppDetail>('POST', `/platform/go/driver-applications/${id}/${action}`, body ?? {}, token)); setNote(null); setNoteText(''); onChanged(); load() }
    catch (e) { setError(errText(e)) } finally { setBusy(false) }
  }
  async function settle() {
    setError(''); setBusy(true)
    try { setActivity(await api.raw<Activity>('POST', `/platform/go/driver-applications/${id}/settlements`, { amount: Number(payAmount), reference: payRef || undefined }, token)); setPayAmount(''); setPayRef('') }
    catch (e) { setError(errText(e)) } finally { setBusy(false) }
  }
  async function view(doc: AppDoc) {
    setError('')
    try { const blob = await api.blob(`/platform/go/driver-applications/${id}/documents/${doc.type}`, token); setPreview({ type: doc.type, url: URL.createObjectURL(blob), pdf: blob.type === 'application/pdf' }) }
    catch (e) { setError(errText(e)) }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{app ? `${app.fullName} · ` : ''}{app && <Chip size="small" color={statusColor(app.status)} label={label(app.status)} />}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!app ? <LoadingBlock /> : (
          <Stack spacing={2.5}>
            {app.reviewNote && <Alert severity="info">Last review note: {app.reviewNote}</Alert>}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
              <Field name="Phone" value={app.phoneNumber} /><Field name="Email" value={app.email} /><Field name="City" value={app.city} /><Field name="Date of birth" value={app.dateOfBirth} />
              <Field name="Vehicle" value={`${label(app.vehicleType ?? '–')} ${app.vehicleNumber ?? ''}`} /><Field name="Model" value={app.vehicleModel} />
              <Field name="Licence no." value={app.licenseNumber} /><Field name="Licence expiry" value={app.licenseExpiry} />
              <Field name="ID proof" value={`${label(app.idProofType ?? '–')} ${app.idProofNumber ?? ''}`} /><Field name="UPI" value={app.payoutUpi} />
              <Field name="Bank account" value={app.payoutAccountNumber ? `${app.payoutAccountName ?? ''} ${app.payoutAccountNumber} ${app.payoutIfsc ?? ''}` : null} />
              <Field name="Submitted" value={app.submittedAt ? formatDateTime(app.submittedAt) : null} />
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Documents</Typography>
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                {Object.entries(docLabels).map(([type, name]) => { const doc = app.documents.find((d) => d.type === type); return <Button key={type} size="small" variant="outlined" disabled={!doc} onClick={() => doc && void view(doc)}>{name}{doc ? '' : ' (missing)'}</Button> })}
              </Stack>
              {preview && (
                <Box sx={{ mt: 1.5 }}>
                  <Typography variant="caption" color="text.secondary">{docLabels[preview.type]}</Typography>
                  {preview.pdf ? <iframe title="document" src={preview.url} style={{ width: '100%', height: 420, border: 0 }} /> : <img alt={docLabels[preview.type]} src={preview.url} style={{ maxWidth: '100%', maxHeight: 420, display: 'block' }} />}
                </Box>
              )}
            </Box>
            {activity && (
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Activity</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 1 }}>
                  <Field name="Trips" value={activity.trips} /><Field name="Delivered" value={activity.delivered} /><Field name="Earnings (fares)" value={money(activity.earnings)} />
                  <Field name="Rating" value={activity.averageRating ? `${activity.averageRating.toFixed(1)} (${activity.ratings})` : 'No ratings'} />
                </Box>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 1 }}>
                  <Field name="Commission earned" value={money(activity.commission)} /><Field name="Paid by driver" value={money(activity.settled)} /><Field name="Commission due from driver" value={money(activity.due)} />
                </Box>
                <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: 'wrap', rowGap: 1 }}>
                  <TextField size="small" type="number" label="Amount received ₹" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
                  <TextField size="small" label="UPI reference" value={payRef} onChange={(e) => setPayRef(e.target.value)} />
                  <Button variant="outlined" disabled={busy || !(Number(payAmount) > 0)} onClick={() => void settle()}>Record payment</Button>
                </Stack>
                {activity.settlements.map((x) => <Typography key={x.id} variant="body2" color="text.secondary">{formatDateTime(x.createdAt)} · {money(x.amount)}{x.reference ? ` · ${x.reference}` : ''}</Typography>)}
                <Typography variant="subtitle2" sx={{ mt: 1.5, mb: 0.5 }}>Recent orders</Typography>
                <OrderList rows={activity.recent} />
              </Box>
            )}
            {note && (
              <Stack spacing={1}>
                <TextField multiline minRows={2} label={note === 'reject' ? 'Reason for rejection (sent to the driver)' : 'What should the driver fix? (sent by email)'} value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                <Stack direction="row" spacing={1}><Button variant="contained" disabled={busy || !noteText.trim()} onClick={() => void act(note, { note: noteText.trim() })}>Send</Button><Button onClick={() => setNote(null)}>Cancel</Button></Stack>
              </Stack>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        {app?.status === 'SUBMITTED' && <>
          <Button variant="contained" color="success" disabled={busy} onClick={() => void act('approve')}>Approve</Button>
          <Button disabled={busy} onClick={() => setNote('request-changes')}>Request changes</Button>
          <Button color="error" disabled={busy} onClick={() => setNote('reject')}>Reject</Button>
        </>}
        {app?.status === 'APPROVED' && <Button color="error" disabled={busy} onClick={() => void act('suspend')}>Suspend driver</Button>}
        {app?.status === 'SUSPENDED' && <Button color="success" disabled={busy} onClick={() => void act('reactivate')}>Reactivate driver</Button>}
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}

const filters = [['SUBMITTED', 'Pending review'], ['APPROVED', 'Approved'], ['NEEDS_CHANGES', 'Changes requested'], ['REJECTED', 'Rejected'], ['SUSPENDED', 'Suspended'], ['DRAFT', 'Incomplete'], ['', 'All']] as const

function Drivers({ token }: { token: string }) {
  const [status, setStatus] = useState<string>('SUBMITTED')
  const [rows, setRows] = useState<AppRow[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<AppRow[]>('GET', `/platform/go/driver-applications${status ? `?status=${status}` : ''}`, undefined, token).then(setRows).catch((e) => setError(errText(e))) }, [status, token])
  useEffect(() => { load() }, [load])
  return (
    <Box>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>{filters.map(([value, name]) => <Chip key={name} label={name} clickable color={status === value ? 'primary' : 'default'} onClick={() => setStatus(value)} />)}</Stack>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rows.length === 0 && <Typography color="text.secondary">No drivers in this list.</Typography>}
      <Stack spacing={1}>
        {rows.map((r) => (
          <Card key={r.id} variant="outlined"><CardActionArea onClick={() => setOpen(r.id)}><CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ flex: 1, minWidth: 200 }}><Typography sx={{ fontWeight: 700 }}>{r.fullName}</Typography><Typography variant="body2" color="text.secondary">{r.phoneNumber} · {r.email}</Typography></Box>
            <Typography variant="body2">{label(r.vehicleType ?? '–')} {r.vehicleNumber ?? ''} · {r.city ?? '–'}</Typography>
            <Chip size="small" color={statusColor(r.status)} label={label(r.status)} />
          </CardContent></CardActionArea></Card>
        ))}
      </Stack>
      {open && <ApplicationDialog id={open} token={token} onClose={() => setOpen(null)} onChanged={load} />}
    </Box>
  )
}

function CustomerDialog({ row, token, onClose, onChanged }: { row: CustomerRow; token: string; onClose: () => void; onChanged: () => void }) {
  const [customer, setCustomer] = useState(row)
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [error, setError] = useState('')
  useEffect(() => { api.raw<OrderRow[]>('GET', `/platform/go/customers/${row.id}/orders`, undefined, token).then(setOrders).catch((e) => setError(errText(e))) }, [row.id, token])
  async function toggle() {
    setError('')
    try { setCustomer(await api.raw<CustomerRow>('POST', `/platform/go/customers/${row.id}/${customer.active ? 'block' : 'unblock'}`, {}, token)); onChanged() } catch (e) { setError(errText(e)) }
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{customer.name ?? customer.phoneNumber} {!customer.active && <Chip size="small" color="error" label="blocked" />}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 2 }}>
          <Field name="Phone" value={customer.phoneNumber} /><Field name="Email" value={customer.email} /><Field name="Joined" value={formatDateTime(customer.joinedAt)} />
          <Field name="Orders" value={`${customer.delivered} delivered of ${customer.orders}`} /><Field name="Total spent" value={money(customer.spent)} />
        </Box>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Orders</Typography>
        <OrderList rows={orders} />
      </DialogContent>
      <DialogActions><Button color={customer.active ? 'error' : 'success'} onClick={() => void toggle()}>{customer.active ? 'Block customer' : 'Unblock customer'}</Button><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  )
}

function Customers({ token }: { token: string }) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<CustomerRow[]>([])
  const [open, setOpen] = useState<CustomerRow | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    const timer = window.setTimeout(() => { api.raw<CustomerRow[]>('GET', `/platform/go/customers?q=${encodeURIComponent(q)}`, undefined, token).then(setRows).catch((e) => setError(errText(e))) }, q ? 300 : 0)
    return () => window.clearTimeout(timer)
  }, [q, token])
  useEffect(() => load(), [load])
  return (
    <Box>
      <TextField size="small" label="Search name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 2, minWidth: 280 }} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rows.length === 0 && <Typography color="text.secondary">No customers found.</Typography>}
      <Stack spacing={1}>
        {rows.map((r) => (
          <Card key={r.id} variant="outlined"><CardActionArea onClick={() => setOpen(r)}><CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ flex: 1, minWidth: 200 }}><Typography sx={{ fontWeight: 700 }}>{r.name ?? r.phoneNumber}</Typography><Typography variant="body2" color="text.secondary">{r.phoneNumber}{r.email ? ` · ${r.email}` : ''}</Typography></Box>
            <Typography variant="body2">{r.delivered}/{r.orders} delivered · {money(r.spent)}</Typography>
            <Chip size="small" color={r.active ? 'success' : 'error'} label={r.active ? 'active' : 'blocked'} />
          </CardContent></CardActionArea></Card>
        ))}
      </Stack>
      {open && <CustomerDialog row={open} token={token} onClose={() => setOpen(null)} onChanged={() => load()} />}
    </Box>
  )
}

export default function GoPeoplePanel({ token }: { token: string }) {
  const [tab, setTab] = useState(0)
  return (
    <Box>
      <Tabs value={tab} onChange={(_, v: number) => setTab(v)} sx={{ mb: 2 }}><Tab label="Drivers" /><Tab label="Customers" /></Tabs>
      {tab === 0 ? <Drivers token={token} /> : <Customers token={token} />}
    </Box>
  )
}
