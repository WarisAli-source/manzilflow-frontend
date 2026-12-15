import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardActionArea, CardContent, Chip, CircularProgress, Container,
  Divider, Stack, Switch, TextField, Typography,
} from '@mui/material'
import { api, ApiError } from '../api'
import type { AuthUser, PlatformCompany, PlatformCompanyDetail, PlatformEntity, PlatformSession, RegisterRequest } from '../types'
import { displayEmail } from '../utils'

type Props = {
  session: PlatformSession | null
  onSignedIn: (session: PlatformSession) => void
  onSignOut: () => void
  onOpenWorkspace: (user: AuthUser, page: string) => void
}

const emptyCompany: RegisterRequest = {
  companyName: '', companyEmail: '', companyPhone: '', gstNumber: '', address: '',
  firstName: '', lastName: '', email: '', password: '',
}

const companyFields: { key: keyof RegisterRequest; label: string; type?: string; optional?: boolean }[] = [
  { key: 'companyName', label: 'Company name' },
  { key: 'companyEmail', label: 'Company email', type: 'email' },
  { key: 'companyPhone', label: 'Company phone', type: 'tel' },
  { key: 'gstNumber', label: 'GST number (optional)', optional: true },
  { key: 'address', label: 'Address' },
  { key: 'firstName', label: 'Admin first name' },
  { key: 'lastName', label: 'Admin last name' },
  { key: 'email', label: 'Admin sign-in email', type: 'email' },
  { key: 'password', label: 'Admin password (8+ characters)', type: 'password' },
]

function message(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.'
}

export default function PlatformPage({ session, onSignedIn, onSignOut, onOpenWorkspace }: Props) {
  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Box>
          <Typography variant="caption" color="text.secondary">MANZILFLOW</Typography>
          <Typography variant="h5" component="h1">Super admin</Typography>
        </Box>
        {session && <Button onClick={onSignOut}>Sign out</Button>}
      </Stack>
      {session
        ? <Console session={session} onOpenWorkspace={onOpenWorkspace} />
        : <SignIn onSignedIn={onSignedIn} />}
    </Container>
  )
}

function SignIn({ onSignedIn }: { onSignedIn: Props['onSignedIn'] }) {
  const [phoneNumber, setPhoneNumber] = useState('+91')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(message(caught))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (sent) {
        onSignedIn(await api.platformVerify(phoneNumber.trim(), code.trim()))
      } else {
        await api.platformRequestCode(phoneNumber.trim())
        setSent(true)
      }
    })
  }

  return (
    <Card>
      <CardContent>
        <Stack component="form" spacing={2} onSubmit={submit}>
          {error && <Alert severity="error">{error}</Alert>}
          {sent && <Alert severity="info">If this number is registered, a 6-digit code has been sent to it.</Alert>}
          <TextField required label="Phone number" type="tel" autoComplete="tel" helperText="With country code, for example +919800000000"
            value={phoneNumber} disabled={sent} onChange={(event) => setPhoneNumber(event.target.value)} />
          {sent && <TextField required autoFocus label="Code" autoComplete="one-time-code"
            slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6, pattern: '\\d{6}' } }}
            value={code} onChange={(event) => setCode(event.target.value)} />}
          <Button type="submit" variant="contained" size="large" disabled={busy}>
            {busy ? 'Please wait…' : sent ? 'Sign in' : 'Send code'}
          </Button>
          {sent && <Button disabled={busy} onClick={() => { setSent(false); setCode('') }}>Change number or resend</Button>}
        </Stack>
      </CardContent>
    </Card>
  )
}

function Console({ session, onOpenWorkspace }: { session: PlatformSession; onOpenWorkspace: Props['onOpenWorkspace'] }) {
  const token = session.accessToken
  const [companies, setCompanies] = useState<PlatformCompany[] | null>(null)
  const [detail, setDetail] = useState<PlatformCompanyDetail | null>(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState<RegisterRequest>(emptyCompany)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (caught) {
      setError(message(caught))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    api.platformCompanies(token)
      .then((result) => { if (!cancelled) setCompanies(result) })
      .catch((caught: unknown) => { if (!cancelled) setError(message(caught)) })
    return () => { cancelled = true }
  }, [token])

  const open = (id: number) => void run(async () => setDetail(await api.platformCompany(id, token)))

  const setActive = (companyId: number, entity: PlatformEntity | null, id: number, active: boolean) => void run(async () => {
    await api.platformSetStatus(companyId, entity, id, active, token)
    setDetail(await api.platformCompany(companyId, token))
    setCompanies(await api.platformCompanies(token))
  })

  const enter = (companyId: number, page: string) => void run(async () => {
    const user = await api.platformOpenSession(companyId, token)
    onOpenWorkspace({ ...user, platformOperator: true }, page)
  })

  function create(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      const created = await api.platformCreateCompany(form, token)
      setForm(emptyCompany)
      setAdding(false)
      setCompanies(await api.platformCompanies(token))
      setDetail(await api.platformCompany(created.id, token))
    })
  }

  const alert = error && <Alert severity="error">{error}</Alert>

  if (detail) {
    const { company } = detail
    return (
      <Stack spacing={2}>
        <Button sx={{ alignSelf: 'flex-start' }} onClick={() => { setDetail(null); setError('') }}>← All companies</Button>
        {alert}
        <Card>
          <CardContent>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h6">{company.name}</Typography>
              <Switch checked={company.active} disabled={busy} slotProps={{ input: { 'aria-label': `${company.name} active` } }}
                onChange={(_, active) => setActive(company.id, null, company.id, active)} />
            </Stack>
            <Typography variant="body2" color="text.secondary">{company.email} · {company.phone}</Typography>
            <Typography variant="body2" color="text.secondary">{company.address}</Typography>
            {!company.active && <Alert severity="warning" sx={{ mt: 1 }}>Inactive: nobody in this company can sign in.</Alert>}
            <Button fullWidth variant="contained" size="large" sx={{ mt: 2 }} disabled={busy} onClick={() => enter(company.id, 'dashboard')}>
              Run this company
            </Button>
          </CardContent>
        </Card>
        <Section title="Admins and team" action="Add" onAction={() => enter(company.id, 'users')} busy={busy}
          rows={detail.users.map((user) => ({ id: user.id, title: `${user.firstName} ${user.lastName}`, subtitle: `${user.role.replace('_', ' ').toLowerCase()} · ${displayEmail(user.email)}`, active: user.enabled }))}
          onToggle={(id, active) => setActive(company.id, 'users', id, active)} />
        <Section title="Drivers" action="Add" onAction={() => enter(company.id, 'drivers')} busy={busy}
          rows={detail.drivers.map((driver) => ({ id: driver.id, title: `${driver.firstName} ${driver.lastName}`, subtitle: `${driver.driverCode} · ${driver.phoneNumber}`, active: driver.active }))}
          onToggle={(id, active) => setActive(company.id, 'drivers', id, active)} />
        <Section title="Vehicles" action="Add" onAction={() => enter(company.id, 'vehicles')} busy={busy}
          rows={detail.vehicles.map((vehicle) => ({ id: vehicle.id, title: vehicle.vehicleNumber, subtitle: `${vehicle.vehicleType} · ${vehicle.registrationNumber}`, active: vehicle.active }))}
          onToggle={(id, active) => setActive(company.id, 'vehicles', id, active)} />
      </Stack>
    )
  }

  if (adding) {
    return (
      <Card>
        <CardContent>
          <Stack component="form" spacing={2} onSubmit={create}>
            <Typography variant="h6">New company and first admin</Typography>
            {alert}
            {companyFields.map((field) => <TextField key={field.key} label={field.label} type={field.type ?? 'text'} required={!field.optional}
              autoComplete={field.type === 'password' ? 'new-password' : 'off'}
              slotProps={field.type === 'password' ? { htmlInput: { minLength: 8 } } : undefined}
              value={form[field.key] ?? ''} onChange={(event) => setForm((current) => ({ ...current, [field.key]: event.target.value }))} />)}
            <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Creating…' : 'Create company'}</Button>
            <Button onClick={() => { setAdding(false); setError('') }} disabled={busy}>Cancel</Button>
          </Stack>
        </CardContent>
      </Card>
    )
  }

  const matches = companies?.filter((company) => `${company.name} ${company.email} ${company.phone}`.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <Stack spacing={1.5}>
      {alert}
      <Overview token={token} />
      <Button variant="contained" size="large" onClick={() => setAdding(true)}>New company</Button>
      <TextField label="Search companies" value={search} onChange={(event) => setSearch(event.target.value)} />
      {!matches && !error && <CircularProgress sx={{ alignSelf: 'center' }} />}
      {matches?.length === 0 && <Typography color="text.secondary">No companies found.</Typography>}
      {matches?.map((company) => (
        <Card key={company.id}>
          <CardActionArea disabled={busy} onClick={() => open(company.id)}>
            <CardContent>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{company.name}</Typography>
                <Chip size="small" color={company.active ? 'success' : 'default'} label={company.active ? 'Active' : 'Inactive'} />
              </Stack>
              <Typography variant="body2" color="text.secondary">{company.email} · {company.phone}</Typography>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}
    </Stack>
  )
}

type OverviewItem = { id: number; name: string; active: boolean; planName: string; monthlyPrice: number | null; maxDrivers: number | null; maxShipmentsPerMonth: number | null; activeDrivers: number; shipmentsLast30Days: number; dormant: boolean }
type OverviewData = { companies: number; activeCompanies: number; dormantCompanies: number; shipmentsLast30Days: number; monthlyRecurring: number; items: OverviewItem[] }

function Overview({ token }: { token: string }) {
  const [data, setData] = useState<OverviewData | null>(null)
  const [note, setNote] = useState('')
  const load = useCallback(() => { api.raw<OverviewData>('GET', '/platform/companies/overview', undefined, token).then(setData).catch(() => setNote('Overview unavailable.')) }, [token])
  useEffect(() => { load() }, [load])
  async function plan(item: OverviewItem) {
    const name = window.prompt('Plan name', item.planName); if (!name) return
    const drivers = window.prompt('Max active drivers (blank = unlimited)', item.maxDrivers?.toString() ?? '')
    const shipments = window.prompt('Max shipments per month (blank = unlimited)', item.maxShipmentsPerMonth?.toString() ?? '')
    const price = window.prompt('Monthly price', item.monthlyPrice?.toString() ?? '0')
    try {
      await api.raw('PUT', `/platform/companies/${item.id}/plan`, { planName: name, maxDrivers: drivers ? Number(drivers) : null, maxShipmentsPerMonth: shipments ? Number(shipments) : null, monthlyPrice: price ? Number(price) : null }, token)
      load()
    } catch (caught) { setNote(caught instanceof ApiError ? caught.message : 'Could not save the plan.') }
  }
  if (!data) return note ? <Alert severity="warning">{note}</Alert> : null
  return <Card><CardContent>
    <Typography variant="subtitle2" sx={{ mb: 1 }}>Business overview</Typography>
    <Typography variant="body2">{data.activeCompanies} active of {data.companies} companies · {data.shipmentsLast30Days} shipments in 30 days · Monthly recurring ₹{data.monthlyRecurring}</Typography>
    {data.dormantCompanies > 0 && <Alert severity="warning" sx={{ my: 1 }}>{data.dormantCompanies} active company(ies) created no shipments in 30 days: {data.items.filter((i) => i.dormant).map((i) => i.name).join(', ')}</Alert>}
    {note && <Alert severity="error" sx={{ my: 1 }}>{note}</Alert>}
    {data.items.map((item) => <Stack key={item.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', py: 0.5 }}>
      <Typography variant="body2">{item.name} · {item.planName} · {item.activeDrivers}/{item.maxDrivers ?? '∞'} drivers · {item.shipmentsLast30Days}/{item.maxShipmentsPerMonth ?? '∞'} shipments</Typography>
      <Button size="small" onClick={() => void plan(item)}>Plan</Button></Stack>)}
  </CardContent></Card>
}

type Row = { id: number; title: string; subtitle: string; active: boolean }

function Section({ title, rows, action, busy, onAction, onToggle }: {
  title: string
  rows: Row[]
  action: string
  busy: boolean
  onAction: () => void
  onToggle: (id: number, active: boolean) => void
}) {
  return (
    <Card>
      <CardContent>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6">{title}</Typography>
          <Button disabled={busy} onClick={onAction}>{action}</Button>
        </Stack>
        {rows.length === 0 && <Typography variant="body2" color="text.secondary">None yet.</Typography>}
        <Stack divider={<Divider flexItem />}>
          {rows.map((row) => (
            <Stack key={row.id} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', py: 1, gap: 1 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.title}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{row.subtitle}</Typography>
              </Box>
              <Switch checked={row.active} disabled={busy} slotProps={{ input: { 'aria-label': `${row.title} active` } }}
                onChange={(_, active) => onToggle(row.id, active)} />
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  )
}
