import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Divider, Drawer, List, ListItemButton, ListItemText,
  MenuItem, Stack, Switch, Tab, Tabs, TextField, Typography,
} from '@mui/material'
import { GridTable } from '../components/grid'
import { api, ApiError } from '../api'
import GoAdminPanel from './GoAdminPanel'
import GoPeoplePanel from './GoPeoplePanel'
import EmailLog from './EmailLog'
import type { AuthUser, PlatformCompanyDetail, PlatformEntity, PlatformSession, RegisterRequest } from '../types'
import { displayEmail, formatDate, formatDateTime } from '../utils'

type Props = { session: PlatformSession; onSignOut: () => void; onOpenWorkspace: (user: AuthUser, page: string) => void }
type Item = {
  id: number; name: string; active: boolean; planName: string; monthlyPrice: number | null; maxDrivers: number | null
  maxShipmentsPerMonth: number | null; activeDrivers: number; shipmentsLast30Days: number; totalShipments: number
  lastShipmentAt: string | null; dormant: boolean; email: string; phone: string; createdAt: string; paidUntil: string | null; users: number; vehicles: number
}
type Overview = { companies: number; activeCompanies: number; dormantCompanies: number; shipmentsLast30Days: number; monthlyRecurring: number; items: Item[] }
type Named = { name: string; count: number }
type Analytics = {
  companies: number; users: number; drivers: number; vehicles: number; customers: number; shipments: number; delivered: number; deliveredRate: number
  statuses: Named[]; daily: { day: string; count: number }[]; topCompanies: Named[]; signups: Named[]
}
type Audit = { id: number; actor: string; action: string; companyId: number | null; detail: string | null; at: string }
type Announcement = { id: number; message: string; severity: string; active: boolean; expiresAt: string | null; createdAt: string }
type Payment = { id: number; companyId: number; companyName: string; amount: number; months: number; paidOn: string; method: string; reference: string | null }

const emptyCompany: RegisterRequest = { companyName: '', companyEmail: '', companyPhone: '', gstNumber: '', address: '', firstName: '', lastName: '', email: '', password: '' }
const fields: { key: keyof RegisterRequest; label: string; type?: string; optional?: boolean }[] = [
  { key: 'companyName', label: 'Company name' }, { key: 'companyEmail', label: 'Company email', type: 'email' }, { key: 'companyPhone', label: 'Company phone', type: 'tel' },
  { key: 'gstNumber', label: 'GST number (optional)', optional: true }, { key: 'address', label: 'Address' }, { key: 'firstName', label: 'Admin first name' },
  { key: 'lastName', label: 'Admin last name' }, { key: 'email', label: 'Admin sign-in email', type: 'email' }, { key: 'password', label: 'Admin password (8+ characters)', type: 'password' },
]
const pages = ['Dashboard', 'Companies', 'Go orders', 'Go people', 'Email log', 'Billing', 'Announcements', 'Audit log'] as const
type PageName = typeof pages[number]
const money = (value: number | null | undefined) => `₹${Number(value ?? 0).toLocaleString('en-IN')}`
const msg = (caught: unknown) => caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.'
const daysUntil = (date: string | null) => date ? Math.ceil((new Date(date).getTime() - Date.now()) / 86400000) : null

function billingState(item: Item): { label: string; color: 'default' | 'success' | 'warning' | 'error' } {
  if (!item.monthlyPrice) return { label: 'No plan fee', color: 'default' }
  const left = daysUntil(item.paidUntil)
  if (left === null) return { label: 'Unpaid', color: 'error' }
  if (left < 0) return { label: `Expired ${-left}d ago`, color: 'error' }
  if (left <= 7) return { label: `Renews in ${left}d`, color: 'warning' }
  return { label: `Paid till ${formatDate(item.paidUntil)}`, color: 'success' }
}

function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return <Card><CardContent><Typography variant="caption" color="text.secondary">{label}</Typography><Typography variant="h5" sx={{ fontWeight: 800 }}>{value}</Typography>{hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}</CardContent></Card>
}

function Bars({ data, height = 120 }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  const width = 100 / Math.max(1, data.length)
  return <svg viewBox={`0 0 100 ${height / 4}`} preserveAspectRatio="none" style={{ width: '100%', height }} role="img" aria-label="Bar chart">
    {data.map((d, i) => { const h = (d.value / max) * (height / 4 - 2); return <rect key={d.label} x={i * width + width * 0.12} y={height / 4 - h} width={width * 0.76} height={h} rx={0.6} fill="#5b7bef"><title>{`${d.label}: ${d.value}`}</title></rect> })}
  </svg>
}

function HBars({ data }: { data: Named[] }) {
  const max = Math.max(1, ...data.map((d) => d.count))
  if (!data.length) return <Typography variant="body2" color="text.secondary">No data yet.</Typography>
  return <Stack spacing={1}>{data.map((d) => <Box key={d.name}><Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography variant="body2">{d.name.replaceAll('_', ' ')}</Typography><Typography variant="body2" sx={{ fontWeight: 700 }}>{d.count}</Typography></Stack>
    <Box sx={{ height: 6, borderRadius: 3, bgcolor: 'action.hover' }}><Box sx={{ height: 6, borderRadius: 3, width: `${(d.count / max) * 100}%`, bgcolor: '#5b7bef' }} /></Box></Box>)}</Stack>
}

function Dashboard({ token, overview, go }: { token: string; overview: Overview; go: (company: number) => void }) {
  const [data, setData] = useState<Analytics | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { api.raw<Analytics>('GET', '/platform/analytics', undefined, token).then(setData).catch((c) => setError(msg(c))) }, [token])
  const attention = overview.items.filter((i) => i.active && (billingState(i).color === 'error' || billingState(i).color === 'warning' || i.dormant))
  return <Stack spacing={2}>
    {error && <Alert severity="error">{error}</Alert>}
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2,1fr)', md: 'repeat(4,1fr)' } }}>
      <Kpi label="Companies" value={`${overview.activeCompanies} / ${overview.companies}`} hint="active / total" />
      <Kpi label="Monthly recurring" value={money(overview.monthlyRecurring)} hint="from active plans" />
      <Kpi label="Shipments (30 days)" value={overview.shipmentsLast30Days} hint={data ? `${data.shipments} all time` : undefined} />
      <Kpi label="Delivered rate" value={data ? `${Math.round(data.deliveredRate * 100)}%` : '…'} hint={data ? `${data.delivered} delivered` : undefined} />
      <Kpi label="Team users" value={data?.users ?? '…'} /><Kpi label="Drivers" value={data?.drivers ?? '…'} /><Kpi label="Vehicles" value={data?.vehicles ?? '…'} /><Kpi label="Customers" value={data?.customers ?? '…'} />
    </Box>
    {data && <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' } }}>
      <Card><CardContent><Typography variant="subtitle2">Shipments created, last 30 days</Typography><Bars data={data.daily.map((d) => ({ label: d.day, value: d.count }))} /></CardContent></Card>
      <Card><CardContent><Typography variant="subtitle2" sx={{ mb: 1 }}>By status</Typography><HBars data={data.statuses} /></CardContent></Card>
      <Card><CardContent><Typography variant="subtitle2" sx={{ mb: 1 }}>Busiest companies</Typography><HBars data={data.topCompanies} /></CardContent></Card>
      <Card><CardContent><Typography variant="subtitle2" sx={{ mb: 1 }}>New companies per month</Typography><HBars data={data.signups} /></CardContent></Card>
    </Box>}
    <Card><CardContent>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Needs attention</Typography>
      {attention.length === 0 ? <Typography variant="body2" color="text.secondary">Everything looks healthy.</Typography> : attention.map((i) => <Stack key={i.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', py: 0.5 }}>
        <Typography variant="body2">{i.name}</Typography>
        <Stack direction="row" spacing={1}>{i.dormant && <Chip size="small" color="warning" label="No shipments in 30 days" />}{billingState(i).color !== 'success' && billingState(i).color !== 'default' && <Chip size="small" color={billingState(i).color} label={billingState(i).label} />}<Button size="small" onClick={() => go(i.id)}>Open</Button></Stack>
      </Stack>)}
    </CardContent></Card>
  </Stack>
}

function Companies({ overview, open, create }: { overview: Overview; open: (id: number) => void; create: () => void }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [sort, setSort] = useState('name')
  const rows = useMemo(() => overview.items.filter((i) => `${i.name} ${i.email} ${i.phone}`.toLowerCase().includes(search.toLowerCase()))
    .filter((i) => filter === 'ALL' || (filter === 'ACTIVE' && i.active) || (filter === 'INACTIVE' && !i.active) || (filter === 'DORMANT' && i.dormant) || (filter === 'DUE' && billingState(i).color === 'error'))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'shipments' ? b.shipmentsLast30Days - a.shipmentsLast30Days : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [overview, search, filter, sort])
  function exportCsv() {
    const lines = [['Name', 'Email', 'Phone', 'Plan', 'Price', 'Active drivers', 'Shipments 30d', 'Total shipments', 'Paid until', 'Active'].join(','),
      ...rows.map((i) => [i.name, i.email, i.phone, i.planName, i.monthlyPrice ?? '', i.activeDrivers, i.shipmentsLast30Days, i.totalShipments, i.paidUntil ?? '', i.active].map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))]
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }))
    const link = document.createElement('a'); link.href = url; link.download = 'companies.csv'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <Card><CardContent>
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
      <TextField size="small" label="Search" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
      <TextField size="small" select label="Show" value={filter} onChange={(e) => setFilter(e.target.value)} sx={{ minWidth: 150 }}>
        {[['ALL', 'All'], ['ACTIVE', 'Active'], ['INACTIVE', 'Inactive'], ['DORMANT', 'No recent shipments'], ['DUE', 'Payment overdue']].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>
      <TextField size="small" select label="Sort" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ minWidth: 150 }}>
        {[['name', 'Name'], ['shipments', 'Busiest'], ['new', 'Newest']].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>
      <Button onClick={exportCsv}>Export CSV</Button><Button variant="contained" onClick={create}>New company</Button>
    </Stack>
    <GridTable columns={[
      { id: 'name', name: 'Company', value: (i) => i.name + ' ' + i.email + ' ' + i.phone, render: (i) => <Box onClick={() => open(i.id)} sx={{ cursor: 'pointer' }}><Typography sx={{ fontWeight: 700 }}>{i.name}</Typography><Typography variant="caption" color="text.secondary">{i.email} · {i.phone}</Typography></Box> },
      { id: 'plan', name: 'Plan', value: (i) => i.planName ?? '', render: (i) => <>{i.planName}{i.monthlyPrice ? ` · ${money(i.monthlyPrice)}` : ''}</> },
      { id: 'drivers', name: 'Drivers', value: (i) => i.activeDrivers, render: (i) => <>{i.activeDrivers}/{i.maxDrivers ?? '∞'}</> },
      { id: 'shipments', name: 'Shipments 30d', value: (i) => i.shipmentsLast30Days, render: (i) => <>{i.shipmentsLast30Days}/{i.maxShipmentsPerMonth ?? '∞'}</> },
      { id: 'billing', name: 'Billing', value: (i) => billingState(i).label, render: (i) => <Chip size="small" color={billingState(i).color} label={billingState(i).label} /> },
      { id: 'status', name: 'Status', value: (i) => i.active ? 'Active' : 'Inactive', render: (i) => <Chip size="small" color={i.active ? 'success' : 'default'} label={i.active ? 'Active' : 'Inactive'} /> },
    ]} rows={rows} emptyText="No companies match." />
  </CardContent></Card>
}

function NewCompany({ token, done, cancel }: { token: string; done: (id: number) => void; cancel: () => void }) {
  const [form, setForm] = useState<RegisterRequest>(emptyCompany)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try { done((await api.platformCreateCompany(form, token)).id) } catch (c) { setError(msg(c)) } finally { setBusy(false) }
  }
  return <Card><CardContent><Stack component="form" spacing={2} onSubmit={submit} sx={{ maxWidth: 560 }}>
    <Typography variant="h6">New company and first admin</Typography>{error && <Alert severity="error">{error}</Alert>}
    {fields.map((f) => <TextField key={f.key} label={f.label} type={f.type ?? 'text'} required={!f.optional} autoComplete="off" slotProps={f.type === 'password' ? { htmlInput: { minLength: 8 } } : undefined}
      value={form[f.key] ?? ''} onChange={(e) => setForm((c) => ({ ...c, [f.key]: e.target.value }))} />)}
    <Stack direction="row" spacing={1}><Button type="submit" variant="contained" disabled={busy}>{busy ? 'Creating…' : 'Create company'}</Button><Button onClick={cancel}>Cancel</Button></Stack>
  </Stack></CardContent></Card>
}

function CompanyDetail({ id, token, item, onChanged, onOpenWorkspace, back }: { id: number; token: string; item: Item | undefined; onChanged: () => void; onOpenWorkspace: Props['onOpenWorkspace']; back: () => void }) {
  const [detail, setDetail] = useState<PlatformCompanyDetail | null>(null)
  const [tab, setTab] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [audit, setAudit] = useState<Audit[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const reload = useCallback(async () => {
    try {
      setDetail(await api.platformCompany(id, token))
      setAudit(await api.raw<Audit[]>('GET', `/platform/audit?companyId=${id}`, undefined, token))
      setPayments((await api.raw<Payment[]>('GET', '/platform/payments', undefined, token)).filter((p) => p.companyId === id))
    } catch (c) { setError(msg(c)) }
  }, [id, token])
  useEffect(() => { void Promise.resolve().then(reload) }, [reload])
  const act = async (fn: () => Promise<unknown>, ok?: string) => { setError(''); setNotice(''); try { await fn(); if (ok) setNotice(ok); await reload(); onChanged() } catch (c) { setError(msg(c)) } }
  const toggle = (entity: PlatformEntity | null, entityId: number, active: boolean) => act(() => api.platformSetStatus(id, entity, entityId, active, token))
  if (!detail || !item) return <Typography>Loading…</Typography>
  const { company } = detail
  const setPlan = () => {
    const name = window.prompt('Plan name', item.planName); if (!name) return
    const d = window.prompt('Max active drivers (blank = unlimited)', item.maxDrivers?.toString() ?? '')
    const s = window.prompt('Max shipments per month (blank = unlimited)', item.maxShipmentsPerMonth?.toString() ?? '')
    const p = window.prompt('Monthly price (₹)', item.monthlyPrice?.toString() ?? '0')
    void act(() => api.raw('PUT', `/platform/companies/${id}/plan`, { planName: name, maxDrivers: d ? Number(d) : null, maxShipmentsPerMonth: s ? Number(s) : null, monthlyPrice: p ? Number(p) : null }, token), 'Plan saved.')
  }
  const pay = () => {
    const amount = window.prompt('Amount received (₹)', item.monthlyPrice?.toString() ?? ''); if (!amount) return
    const months = window.prompt('Months paid for', '1'); if (!months) return
    const reference = window.prompt('Reference / UTR (optional)', '') ?? ''
    void act(() => api.raw('POST', `/platform/companies/${id}/payments`, { amount: Number(amount), months: Number(months), method: 'MANUAL', reference }, token), 'Payment recorded.')
  }
  const reset = (userId: number, email: string) => {
    const password = window.prompt(`New password for ${email} (8+ characters)`); if (!password) return
    void act(() => api.raw('PUT', `/platform/companies/${id}/users/${userId}/password`, { password }, token), 'Password changed. Share it with the user securely.')
  }
  const list = (rows: { id: number; title: string; sub: string; active: boolean; extra?: ReactNode }[], entity: PlatformEntity) => rows.length === 0 ? <Typography color="text.secondary">None yet.</Typography>
    : rows.map((r) => <Stack key={r.id} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', py: 0.75 }}><Box><Typography sx={{ fontWeight: 650 }}>{r.title}</Typography><Typography variant="caption" color="text.secondary">{r.sub}</Typography></Box>
      <Stack direction="row" sx={{ alignItems: 'center' }}>{r.extra}<Switch checked={r.active} onChange={(_, a) => void toggle(entity, r.id, a)} /></Stack></Stack>)
  return <Stack spacing={2}>
    <Button sx={{ alignSelf: 'flex-start' }} onClick={back}>← All companies</Button>
    {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
    <Card><CardContent>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
        <Box><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Typography variant="h5" sx={{ fontWeight: 800 }}>{company.name}</Typography><Chip size="small" color={company.active ? 'success' : 'default'} label={company.active ? 'Active' : 'Inactive'} /></Stack>
          <Typography variant="body2" color="text.secondary">{company.email} · {company.phone}</Typography><Typography variant="body2" color="text.secondary">{company.address}{company.gstNumber ? ` · GST ${company.gstNumber}` : ''}</Typography>
          <Typography variant="caption" color="text.secondary">Joined {formatDate(item.createdAt)} · last shipment {item.lastShipmentAt ? formatDateTime(item.lastShipmentAt) : 'never'}</Typography></Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'flex-start', gap: 1 }}>
          <Button variant="contained" onClick={() => void act(async () => { onOpenWorkspace({ ...(await api.platformOpenSession(id, token)), platformOperator: true }, 'dashboard') })}>Run this company</Button>
          <Button variant="outlined" onClick={setPlan}>Edit plan</Button><Button variant="outlined" onClick={pay}>Record payment</Button>
          <Button variant="outlined" color={company.active ? 'error' : 'success'} onClick={() => void toggle(null, id, !company.active)}>{company.active ? 'Deactivate' : 'Activate'}</Button>
        </Stack>
      </Stack>
      {!company.active && <Alert severity="warning" sx={{ mt: 2 }}>Inactive: nobody in this company can sign in.</Alert>}
      <Box sx={{ display: 'grid', gap: 2, mt: 2, gridTemplateColumns: { xs: 'repeat(2,1fr)', md: 'repeat(4,1fr)' } }}>
        <Kpi label="Plan" value={item.planName} hint={item.monthlyPrice ? `${money(item.monthlyPrice)} / month` : 'no fee'} /><Kpi label="Drivers" value={`${item.activeDrivers}/${item.maxDrivers ?? '∞'}`} />
        <Kpi label="Shipments (30d)" value={`${item.shipmentsLast30Days}/${item.maxShipmentsPerMonth ?? '∞'}`} hint={`${item.totalShipments} total`} /><Kpi label="Billing" value={billingState(item).label} />
      </Box>
    </CardContent></Card>
    <Card><CardContent>
      <Tabs value={tab} onChange={(_, v: number) => setTab(v)} variant="scrollable" sx={{ mb: 2 }}>{['Team', 'Drivers', 'Vehicles', 'Payments', 'Activity'].map((t) => <Tab key={t} label={t} />)}</Tabs>
      {tab === 0 && list(detail.users.map((u) => ({ id: u.id, title: `${u.firstName} ${u.lastName}`, sub: `${u.role.replace('_', ' ').toLowerCase()} · ${displayEmail(u.email)}`, active: u.enabled, extra: <Button size="small" onClick={() => reset(u.id, u.email)}>Reset password</Button> })), 'users')}
      {tab === 1 && list(detail.drivers.map((d) => ({ id: d.id, title: `${d.firstName} ${d.lastName}`, sub: `${d.driverCode} · ${d.phoneNumber} · licence ${formatDate(d.licenseExpiryDate)}`, active: d.active })), 'drivers')}
      {tab === 2 && list(detail.vehicles.map((v) => ({ id: v.id, title: v.vehicleNumber, sub: `${v.vehicleType} · insurance ${formatDate(v.insuranceExpiryDate)}`, active: v.active })), 'vehicles')}
      {tab === 3 && (payments.length === 0 ? <Typography color="text.secondary">No payments recorded.</Typography> : payments.map((p) => <Typography key={p.id} variant="body2" sx={{ py: 0.5 }}>{formatDate(p.paidOn)} · {money(p.amount)} for {p.months} month(s) · {p.method}{p.reference ? ` · ${p.reference}` : ''}</Typography>))}
      {tab === 4 && (audit.length === 0 ? <Typography color="text.secondary">No activity yet.</Typography> : audit.map((a) => <Typography key={a.id} variant="body2" sx={{ py: 0.5 }}>{formatDateTime(a.at)} · <b>{a.action.replaceAll('_', ' ').toLowerCase()}</b> {a.detail ?? ''}</Typography>))}
    </CardContent></Card>
  </Stack>
}

function Billing({ token, overview, open }: { token: string; overview: Overview; open: (id: number) => void }) {
  const [payments, setPayments] = useState<Payment[]>([])
  useEffect(() => { api.raw<Payment[]>('GET', '/platform/payments', undefined, token).then(setPayments).catch(() => undefined) }, [token])
  const monthStart = new Date(); monthStart.setDate(1)
  const collected = payments.filter((p) => new Date(p.paidOn) >= monthStart).reduce((sum, p) => sum + p.amount, 0)
  const due = overview.items.filter((i) => i.active && i.monthlyPrice && (billingState(i).color === 'error' || billingState(i).color === 'warning'))
  return <Stack spacing={2}>
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2,1fr)', md: 'repeat(3,1fr)' } }}>
      <Kpi label="Monthly recurring" value={money(overview.monthlyRecurring)} /><Kpi label="Collected this month" value={money(collected)} /><Kpi label="Renewals due / overdue" value={due.length} />
    </Box>
    <Card><CardContent><Typography variant="subtitle2" sx={{ mb: 1 }}>Due or overdue</Typography>
      {due.length === 0 ? <Typography variant="body2" color="text.secondary">No payments are due.</Typography> : due.map((i) => <Stack key={i.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', py: 0.5 }}><Typography variant="body2">{i.name} · {money(i.monthlyPrice)}</Typography><Stack direction="row" spacing={1}><Chip size="small" color={billingState(i).color} label={billingState(i).label} /><Button size="small" onClick={() => open(i.id)}>Open</Button></Stack></Stack>)}</CardContent></Card>
    <Card><CardContent><Typography variant="subtitle2" sx={{ mb: 1 }}>Recent payments</Typography>
      {payments.length === 0 ? <Typography variant="body2" color="text.secondary">No payments yet. Record one from a company page.</Typography> : <GridTable columns={[
        { id: 'paidOn', name: 'Date', value: (p) => p.paidOn, render: (p) => formatDate(p.paidOn) },
        { id: 'company', name: 'Company', value: (p) => p.companyName },
        { id: 'amount', name: 'Amount', value: (p) => Number(p.amount), render: (p) => money(p.amount) },
        { id: 'months', name: 'Months', value: (p) => p.months },
        { id: 'reference', name: 'Reference', value: (p) => p.reference ?? p.method },
      ]} rows={payments} />}</CardContent></Card>
  </Stack>
}

function Announcements({ token }: { token: string }) {
  const [items, setItems] = useState<Announcement[]>([])
  const [text, setText] = useState('')
  const [severity, setSeverity] = useState('INFO')
  const [days, setDays] = useState('7')
  const [error, setError] = useState('')
  const load = useCallback(() => { api.raw<Announcement[]>('GET', '/platform/announcements', undefined, token).then(setItems).catch((c) => setError(msg(c))) }, [token])
  useEffect(() => { load() }, [load])
  return <Stack spacing={2}>
    {error && <Alert severity="error">{error}</Alert>}
    <Card><CardContent><Stack component="form" spacing={1.5} onSubmit={(e) => { e.preventDefault(); setError(''); api.raw('POST', '/platform/announcements', { message: text, severity, days: Number(days) || null }, token).then(() => { setText(''); load() }).catch((c) => setError(msg(c))) }}>
      <Typography variant="subtitle2">Message every company, driver and customer</Typography>
      <TextField required multiline minRows={2} label="Announcement" value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
      <Stack direction="row" spacing={1.5}><TextField select size="small" label="Type" value={severity} onChange={(e) => setSeverity(e.target.value)} sx={{ minWidth: 130 }}><MenuItem value="INFO">Information</MenuItem><MenuItem value="WARNING">Warning</MenuItem></TextField>
        <TextField size="small" type="number" label="Show for (days)" value={days} onChange={(e) => setDays(e.target.value)} /><Button type="submit" variant="contained">Publish</Button></Stack></Stack></CardContent></Card>
    <Card><CardContent>{items.length === 0 ? <Typography color="text.secondary">No announcements yet.</Typography> : items.map((a) => <Stack key={a.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', py: 0.75 }}>
      <Box><Typography variant="body2">{a.message}</Typography><Typography variant="caption" color="text.secondary">{a.severity.toLowerCase()} · posted {formatDate(a.createdAt)}{a.expiresAt ? ` · until ${formatDate(a.expiresAt)}` : ''}</Typography></Box>
      <Switch checked={a.active} onChange={(_, active) => void api.raw('PATCH', `/platform/announcements/${a.id}`, { active }, token).then(load)} /></Stack>)}</CardContent></Card>
  </Stack>
}

function AuditLog({ token }: { token: string }) {
  const [rows, setRows] = useState<Audit[]>([])
  const [search, setSearch] = useState('')
  useEffect(() => { api.raw<Audit[]>('GET', '/platform/audit', undefined, token).then(setRows).catch(() => undefined) }, [token])
  const shown = rows.filter((r) => `${r.action} ${r.detail ?? ''} ${r.actor}`.toLowerCase().includes(search.toLowerCase()))
  return <Card><CardContent><TextField size="small" label="Search activity" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 2 }} />
    <GridTable search={false} columns={[
      { id: 'at', name: 'When', value: (r) => r.at, render: (r) => formatDateTime(r.at) },
      { id: 'actor', name: 'Who', value: (r) => r.actor.replace('platform:', '') },
      { id: 'action', name: 'Action', value: (r) => r.action.replaceAll('_', ' ').toLowerCase() },
      { id: 'detail', name: 'Details', value: (r) => r.detail ?? '' },
    ]} rows={shown} /></CardContent></Card>
}

export default function PlatformConsole({ session, onSignOut, onOpenWorkspace }: Props) {
  const token = session.accessToken
  const [page, setPageState] = useState<PageName>(() => { try { const saved = sessionStorage.getItem('manzilflow.platformPage'); return (pages as readonly string[]).includes(saved ?? '') ? saved as PageName : 'Dashboard' } catch { return 'Dashboard' } })
  const setPage = (name: PageName) => { setPageState(name); try { sessionStorage.setItem('manzilflow.platformPage', name) } catch { /* ignore */ } }
  const [companyId, setCompanyId] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [error, setError] = useState('')
  const [drawer, setDrawer] = useState(false)
  const refresh = useCallback(() => { api.raw<Overview>('GET', '/platform/companies/overview', undefined, token).then(setOverview).catch((c) => setError(msg(c))) }, [token])
  useEffect(() => { refresh() }, [refresh])
  const open = (id: number) => { setCompanyId(id); setCreating(false); setPage('Companies') }
  const nav = <List sx={{ p: 1 }}>{pages.map((name) => <ListItemButton key={name} selected={page === name && !companyId} onClick={() => { setPage(name); setCompanyId(null); setCreating(false); setDrawer(false) }}><ListItemText primary={name} /></ListItemButton>)}</List>
  let content: ReactNode = <Typography>Loading…</Typography>
  if (overview) {
    if (creating) content = <NewCompany token={token} cancel={() => setCreating(false)} done={(id) => { refresh(); open(id) }} />
    else if (companyId) content = <CompanyDetail key={companyId} id={companyId} token={token} item={overview.items.find((i) => i.id === companyId)} onChanged={refresh} onOpenWorkspace={onOpenWorkspace} back={() => setCompanyId(null)} />
    else if (page === 'Dashboard') content = <Dashboard token={token} overview={overview} go={open} />
    else if (page === 'Companies') content = <Companies overview={overview} open={open} create={() => setCreating(true)} />
    else if (page === 'Go orders') content = <GoAdminPanel token={token} />
    else if (page === 'Go people') content = <GoPeoplePanel token={token} />
    else if (page === 'Email log') content = <EmailLog token={token} />
    else if (page === 'Billing') content = <Billing token={token} overview={overview} open={open} />
    else if (page === 'Announcements') content = <Announcements token={token} />
    else content = <AuditLog token={token} />
  }
  return <Box sx={{ display: 'flex', minHeight: '100vh' }}>
    <Drawer variant="permanent" sx={{ display: { xs: 'none', md: 'block' }, width: 230, '& .MuiDrawer-paper': { width: 230 } }}>
      <Box sx={{ p: 2.5 }}><Typography variant="caption" color="text.secondary">MANZILFLOW</Typography><Typography variant="h6" sx={{ fontWeight: 800 }}>Super admin</Typography></Box>{nav}
      <Box sx={{ flex: 1 }} /><Divider /><Box sx={{ p: 1.5 }}><Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{session.phoneNumber}</Typography><Button fullWidth onClick={onSignOut}>Sign out</Button></Box>
    </Drawer>
    <Drawer open={drawer} onClose={() => setDrawer(false)} sx={{ display: { md: 'none' }, '& .MuiDrawer-paper': { width: 230 } }}>{nav}</Drawer>
    <Box component="main" sx={{ flex: 1, p: { xs: 1.5, md: 3 }, minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Button sx={{ display: { md: 'none' } }} onClick={() => setDrawer(true)}>☰ Menu</Button><Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>{companyId ? 'Company' : creating ? 'New company' : page}</Typography></Stack>
        <Stack direction="row" spacing={1}><Button onClick={refresh}>Refresh</Button><Button sx={{ display: { md: 'none' } }} onClick={onSignOut}>Sign out</Button></Stack>
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {content}
    </Box>
  </Box>
}
