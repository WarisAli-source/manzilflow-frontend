import { useCallback, useEffect, useState } from 'react'
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import QRCode from 'qrcode'
import { api } from '../api'
import { GridTable } from '../components/grid'

const money = (value: number) => `₹${Number(value).toFixed(2)}`
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

type Attempt = {
  id: number; shipmentId: number; shipmentNumber: string; customerName: string; customerPhone: string; deliveryAddress: string
  driverName?: string; reason: string; note?: string; attemptedAt: string; reattemptOn?: string; attemptCount: number; returnRecommended: boolean
}

export function NdrTab({ token }: { token: string }) {
  const [rows, setRows] = useState<Attempt[]>([])
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<Attempt[]>('GET', '/ndr', undefined, token).then(setRows).catch((e) => setError(msg(e))) }, [token])
  useEffect(() => { const first = window.setTimeout(load, 0); return () => window.clearTimeout(first) }, [load])

  async function resolve(row: Attempt) {
    const date = window.prompt('New delivery date (YYYY-MM-DD), or leave empty if no new date', row.reattemptOn ?? '')
    if (date === null) return
    const note = window.prompt('Note (optional)') ?? ''
    setError('')
    try { await api.raw('POST', `/ndr/${row.id}/resolve`, { note: note || undefined, reattemptOn: date || undefined }, token); load() } catch (e) { setError(msg(e)) }
  }

  return <Stack spacing={1.5}>
    <Typography variant="body2" color="text.secondary">Shipments a driver could not deliver. After 3 tries a return to the sender is recommended. Mark each one handled once you have spoken to the customer.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {rows.length === 0 && <Typography color="text.secondary">No failed deliveries waiting. 🎉</Typography>}
    {rows.map((row) => <Box key={row.id} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 700 }}>{row.shipmentNumber} · {row.customerName} · {row.customerPhone}</Typography>
        <Stack direction="row" spacing={1}>
          <Chip size="small" label={row.reason.replaceAll('_', ' ').toLowerCase()} />
          <Chip size="small" color={row.returnRecommended ? 'error' : 'warning'} label={`${row.attemptCount} ${row.attemptCount === 1 ? 'try' : 'tries'}`} />
        </Stack>
      </Stack>
      <Typography variant="body2">{row.deliveryAddress}</Typography>
      <Typography variant="body2" color="text.secondary">Driver {row.driverName ?? '—'} · {new Date(row.attemptedAt).toLocaleString()}{row.note ? ` · ${row.note}` : ''}{row.reattemptOn ? ` · retry on ${row.reattemptOn}` : ''}</Typography>
      {row.returnRecommended && <Alert severity="warning" sx={{ mt: 1 }}>Three failed tries: consider returning this shipment to the sender.</Alert>}
      <Button size="small" sx={{ mt: 1 }} onClick={() => void resolve(row)}>Mark handled</Button>
    </Box>)}
  </Stack>
}

type Cod = { id: number; shipmentId: number; shipmentNumber: string; amount: number; driverName?: string; status: string; remittanceRef?: string }
type ShipmentLite = { id: number; shipmentNumber: string; customerName: string; pickupAddress: string; deliveryAddress: string; status: string; weight?: number }

async function loadShipments(token: string) {
  const page = await api.raw<{ content: ShipmentLite[] }>('GET', '/shipments?size=100', undefined, token)
  return page.content
}

export function CodTab({ token }: { token: string }) {
  const [rows, setRows] = useState<Cod[]>([])
  const [shipments, setShipments] = useState<ShipmentLite[]>([])
  const [shipmentId, setShipmentId] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(() => {
    api.raw<Cod[]>('GET', '/cod', undefined, token).then(setRows).catch((e) => setError(msg(e)))
    loadShipments(token).then(setShipments).catch(() => undefined)
  }, [token])
  useEffect(() => { const first = window.setTimeout(load, 0); return () => window.clearTimeout(first) }, [load])

  async function call(method: string, path: string, body?: unknown) {
    setError('')
    try { await api.raw(method, path, body ?? {}, token); load() } catch (e) { setError(msg(e)) }
  }

  const inHand = rows.filter((r) => r.status === 'COLLECTED').reduce((sum, r) => sum + r.amount, 0)
  const toPay = rows.filter((r) => r.status === 'HANDED_OVER').reduce((sum, r) => sum + r.amount, 0)

  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">Cash on delivery: set the amount on a shipment, the driver marks it collected, you record the handover from the driver, then pay the sender.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <Alert severity="info">With drivers: <b>{money(inHand)}</b></Alert>
      <Alert severity="success">In office, to pay senders: <b>{money(toPay)}</b></Alert>
    </Stack>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <TextField select size="small" label="Shipment" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)} sx={{ minWidth: 260 }}>
        {shipments.filter((s) => s.status !== 'CANCELLED').map((s) => <MenuItem key={s.id} value={String(s.id)}>{s.shipmentNumber} · {s.customerName}</MenuItem>)}
      </TextField>
      <TextField size="small" type="number" label="COD amount ₹" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <Button variant="contained" disabled={!shipmentId || !amount} onClick={() => void call('PUT', `/cod/shipments/${shipmentId}`, { amount: Number(amount) })}>Set COD</Button>
    </Stack>
    <GridTable columns={[
      { id: 'shipmentNumber', name: 'Shipment', value: (row) => row.shipmentNumber },
      { id: 'amount', name: 'Amount', value: (row) => Number(row.amount), render: (row) => money(row.amount) },
      { id: 'driverName', name: 'Driver', value: (row) => row.driverName ?? '—' },
      { id: 'status', name: 'Status', value: (row) => row.status, render: (row) => <><Chip size="small" label={row.status.replaceAll('_', ' ').toLowerCase()} />{row.remittanceRef ? ` ref ${row.remittanceRef}` : ''}</> },
      { id: 'action', name: '', sortable: false, value: () => '', render: (row) => <>
        {row.status === 'COLLECTED' && <Button size="small" onClick={() => void call('POST', `/cod/${row.id}/handover`)}>Cash received from driver</Button>}
        {row.status === 'HANDED_OVER' && <Button size="small" onClick={() => { const reference = window.prompt('Payment reference (UTR / cheque no.)'); if (reference) void call('POST', `/cod/${row.id}/remit`, { reference }) }}>Paid to sender</Button>}
      </> },
    ]} rows={rows} />
  </Stack>
}

type Card = { id: number; name: string; maxWeightKg?: number | null; baseCharge: number; perKg: number; perKm: number; active: boolean }

export function RateCardsTab({ token, admin }: { token: string; admin: boolean }) {
  const [cards, setCards] = useState<Card[]>([])
  const [form, setForm] = useState({ name: '', maxWeightKg: '', baseCharge: '', perKg: '', perKm: '' })
  const [quote, setQuote] = useState({ weightKg: '', distanceKm: '' })
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<Card[]>('GET', '/rate-cards', undefined, token).then(setCards).catch((e) => setError(msg(e))) }, [token])
  useEffect(() => { const first = window.setTimeout(load, 0); return () => window.clearTimeout(first) }, [load])

  async function add() {
    setError('')
    try {
      await api.raw('POST', '/rate-cards', { name: form.name, maxWeightKg: form.maxWeightKg ? Number(form.maxWeightKg) : null, baseCharge: Number(form.baseCharge), perKg: Number(form.perKg), perKm: Number(form.perKm), active: true }, token)
      setForm({ name: '', maxWeightKg: '', baseCharge: '', perKg: '', perKm: '' }); load()
    } catch (e) { setError(msg(e)) }
  }
  async function remove(id: number) { try { await api.raw('DELETE', `/rate-cards/${id}`, undefined, token); load() } catch (e) { setError(msg(e)) } }
  async function runQuote() {
    setError(''); setResult('')
    try {
      const response = await api.raw<{ rateCardName: string; charge: number }>('POST', '/rate-cards/quote', { weightKg: Number(quote.weightKg), distanceKm: Number(quote.distanceKm) }, token)
      setResult(`${money(response.charge)} using "${response.rateCardName}"`)
    } catch (e) { setError(msg(e)) }
  }

  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">Charge = base + per kg × weight + per km × distance. The card with the smallest weight limit that fits is used; leave the limit empty for "any weight".</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {admin && <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
      <TextField size="small" label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <TextField size="small" type="number" label="Up to kg (optional)" value={form.maxWeightKg} onChange={(e) => setForm({ ...form, maxWeightKg: e.target.value })} />
      <TextField size="small" type="number" label="Base ₹" value={form.baseCharge} onChange={(e) => setForm({ ...form, baseCharge: e.target.value })} />
      <TextField size="small" type="number" label="Per kg ₹" value={form.perKg} onChange={(e) => setForm({ ...form, perKg: e.target.value })} />
      <TextField size="small" type="number" label="Per km ₹" value={form.perKm} onChange={(e) => setForm({ ...form, perKm: e.target.value })} />
      <Button variant="contained" disabled={!form.name || !form.baseCharge || !form.perKg || !form.perKm} onClick={() => void add()}>Add</Button>
    </Stack>}
    <GridTable columns={[
      { id: 'name', name: 'Name', value: (card) => card.name },
      { id: 'maxWeightKg', name: 'Up to kg', value: (card) => card.maxWeightKg ?? 'any' },
      { id: 'baseCharge', name: 'Base', value: (card) => Number(card.baseCharge), render: (card) => money(card.baseCharge) },
      { id: 'perKg', name: 'Per kg', value: (card) => Number(card.perKg), render: (card) => money(card.perKg) },
      { id: 'perKm', name: 'Per km', value: (card) => Number(card.perKm), render: (card) => money(card.perKm) },
      { id: 'action', name: '', sortable: false, value: () => '', render: (card) => admin ? <Button size="small" color="error" onClick={() => void remove(card.id)}>Delete</Button> : null },
    ]} rows={cards} />
    <Typography variant="subtitle2">Quick quote</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
      <TextField size="small" type="number" label="Weight kg" value={quote.weightKg} onChange={(e) => setQuote({ ...quote, weightKg: e.target.value })} />
      <TextField size="small" type="number" label="Distance km" value={quote.distanceKm} onChange={(e) => setQuote({ ...quote, distanceKm: e.target.value })} />
      <Button variant="outlined" disabled={!quote.weightKg || !quote.distanceKm} onClick={() => void runQuote()}>Get price</Button>
      {result && <Typography sx={{ fontWeight: 700 }}>{result}</Typography>}
    </Stack>
  </Stack>
}

export function LabelsTab({ token }: { token: string }) {
  const [shipments, setShipments] = useState<ShipmentLite[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [error, setError] = useState('')
  useEffect(() => { loadShipments(token).then(setShipments).catch((e) => setError(msg(e))) }, [token])

  async function print() {
    const chosen = shipments.filter((s) => selected.includes(s.id))
    const cards = await Promise.all(chosen.map(async (s) => {
      const qr = await QRCode.toDataURL(`${window.location.origin}/track/${encodeURIComponent(s.shipmentNumber)}`, { margin: 1, width: 160 })
      const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
      return `<div class="l"><img src="${qr}"/><div><b>${esc(s.shipmentNumber)}</b><br/>To: ${esc(s.customerName)}<br/>${esc(s.deliveryAddress)}<br/><small>From: ${esc(s.pickupAddress)}</small></div></div>`
    }))
    const win = window.open('', '_blank')
    if (!win) { setError('Allow pop-ups to print labels.'); return }
    win.document.write(`<html><head><title>Shipment labels</title><style>body{font-family:Arial,sans-serif}.l{display:flex;gap:12px;border:1px dashed #333;padding:10px;margin:8px;width:420px;page-break-inside:avoid}.l img{width:120px;height:120px}</style></head><body>${cards.join('')}<script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  return <Stack spacing={1}>
    <Typography variant="body2" color="text.secondary">Print a label with a QR code for each parcel. Scanning the code opens the public tracking page for that shipment.</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    <Box sx={{ maxHeight: 320, overflow: 'auto' }}>
      {shipments.map((s) => <Box key={s.id}><FormControlLabel control={<Checkbox checked={selected.includes(s.id)} onChange={(e) => setSelected((list) => e.target.checked ? [...list, s.id] : list.filter((id) => id !== s.id))} />} label={`${s.shipmentNumber} · ${s.customerName} · ${s.deliveryAddress}`} /></Box>)}
    </Box>
    <Box><Button variant="contained" disabled={selected.length === 0} onClick={() => void print()}>Print {selected.length || ''} label{selected.length === 1 ? '' : 's'}</Button></Box>
  </Stack>
}
