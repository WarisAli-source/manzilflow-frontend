import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent,
  DialogTitle, IconButton, MenuItem, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Tooltip, Typography,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined'
import { api, ApiError } from '../api'
import type { AuthUser, Company, CompanyUpdate, Driver, DriverInput, Role, User, UserInput, Vehicle, VehicleInput } from '../types'
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/common'
import { formatDate, displayEmail } from '../utils'

export type ManagementSection = 'company' | 'users' | 'drivers' | 'vehicles'
type FormValues = Record<string, string>
type Props = { section: ManagementSection; user: AuthUser }

const initialForm: Record<Exclude<ManagementSection, 'company'>, FormValues> = {
  users: { firstName: '', lastName: '', email: '', role: 'DISPATCHER', password: '', driverId: '' },
  drivers: { driverCode: '', firstName: '', lastName: '', phoneNumber: '', licenseNumber: '', licenseExpiryDate: '' },
  vehicles: { vehicleNumber: '', vehicleType: '', capacity: '', registrationNumber: '', insuranceExpiryDate: '' },
}

const fieldLabels: Record<string, string> = {
  firstName: 'First name', lastName: 'Last name', email: 'Email address', password: 'Temporary password',
  role: 'Role', driverId: 'Linked driver', driverCode: 'Driver code', phoneNumber: 'Phone number',
  licenseNumber: 'License number', licenseExpiryDate: 'License expiry date', vehicleNumber: 'Vehicle number',
  vehicleType: 'Vehicle type', capacity: 'Capacity', registrationNumber: 'Registration number',
  insuranceExpiryDate: 'Insurance expiry date',
}

export default function ManagementPage({ section, user }: Props) {
  const isAdmin = user.role === 'COMPANY_ADMIN'
  const [company, setCompany] = useState<Company | null>(null)
  const [users, setUsers] = useState<User[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [companyValues, setCompanyValues] = useState<FormValues>({})
  const [values, setValues] = useState<FormValues>({})
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      if (section === 'company') {
        const result = await api.company(user.accessToken)
        setCompany(result)
        setCompanyValues({ companyName: result.name, email: result.email, phone: result.phone, gstNumber: result.gstNumber ?? '', address: result.address })
      } else if (section === 'users') {
        const [result, driverList] = await Promise.all([api.users(user.accessToken), api.drivers(user.accessToken)])
        setUsers(result)
        setDrivers(driverList)
      } else if (section === 'drivers') {
        setDrivers(await api.drivers(user.accessToken))
      } else {
        setVehicles(await api.vehicles(user.accessToken))
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : `Unable to load ${section}.`)
    } finally {
      setLoading(false)
    }
  }, [section, user.accessToken])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const title = section === 'company' ? 'Company profile' : section === 'users' ? 'Team members' : section === 'drivers' ? 'Drivers' : 'Vehicles'
  const description = section === 'company' ? 'Keep your company information up to date.' :
    section === 'users' ? 'Manage access and roles for your company team.' :
      section === 'drivers' ? 'Your driver roster and license information.' : 'Keep track of vehicles in your fleet.'

  const openNew = () => {
    if (section === 'company') return
    setEditingId(null)
    setValues({ ...initialForm[section] })
    setError('')
    setDialogOpen(true)
  }

  const openEdit = (record: User | Driver | Vehicle) => {
    setEditingId(record.id)
    if (section === 'users') {
      const current = record as User
      setValues({ firstName: current.firstName, lastName: current.lastName, email: current.email, role: current.role, password: '', driverId: current.driverId?.toString() ?? '' })
    } else if (section === 'drivers') {
      const current = record as Driver
      setValues({ driverCode: current.driverCode, firstName: current.firstName, lastName: current.lastName, phoneNumber: current.phoneNumber, licenseNumber: current.licenseNumber, licenseExpiryDate: current.licenseExpiryDate })
    } else {
      const current = record as Vehicle
      setValues({ vehicleNumber: current.vehicleNumber, vehicleType: current.vehicleType, capacity: String(current.capacity), registrationNumber: current.registrationNumber, insuranceExpiryDate: current.insuranceExpiryDate })
    }
    setError('')
    setDialogOpen(true)
  }

  async function saveCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const body: CompanyUpdate = {
        companyName: companyValues.companyName,
        email: companyValues.email,
        phone: companyValues.phone,
        address: companyValues.address,
        ...(companyValues.gstNumber ? { gstNumber: companyValues.gstNumber } : {}),
      }
      await api.updateCompany(body, user.accessToken)
      setNotice('Company profile updated.')
      await load()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to save company profile.')
    } finally {
      setSaving(false)
    }
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (section === 'users') {
        const role = values.role as Role
        const body: UserInput = {
          firstName: values.firstName,
          lastName: values.lastName,
          email: values.email,
          role,
          ...(values.password ? { password: values.password } : {}),
          ...(role === 'DRIVER' && values.driverId ? { driverId: Number(values.driverId) } : {}),
        }
        if (editingId) await api.updateUser(editingId, body, user.accessToken)
        else await api.createUser(body, user.accessToken)
      } else if (section === 'drivers') {
        const body: DriverInput = {
          driverCode: values.driverCode, firstName: values.firstName, lastName: values.lastName,
          phoneNumber: values.phoneNumber, licenseNumber: values.licenseNumber, licenseExpiryDate: values.licenseExpiryDate,
        }
        if (editingId) await api.updateDriver(editingId, body, user.accessToken)
        else await api.createDriver(body, user.accessToken)
      } else if (section === 'vehicles') {
        const body: VehicleInput = {
          vehicleNumber: values.vehicleNumber, vehicleType: values.vehicleType, capacity: Number(values.capacity),
          registrationNumber: values.registrationNumber, insuranceExpiryDate: values.insuranceExpiryDate,
        }
        if (editingId) await api.updateVehicle(editingId, body, user.accessToken)
        else await api.createVehicle(body, user.accessToken)
      }
      setDialogOpen(false)
      setNotice(`${section === 'users' ? 'Team member' : section === 'drivers' ? 'Driver' : 'Vehicle'} ${editingId ? 'updated' : 'created'} successfully.`)
      await load()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to save changes.')
    } finally {
      setSaving(false)
    }
  }

  async function deactivate() {
    if (!confirmId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (section === 'users') await api.disableUser(confirmId, user.accessToken)
      else if (section === 'drivers') await api.deactivateDriver(confirmId, user.accessToken)
      else await api.deactivateVehicle(confirmId, user.accessToken)
      setConfirmId(null)
      setNotice(`${section === 'users' ? 'Team member' : section === 'drivers' ? 'Driver' : 'Vehicle'} deactivated.`)
      await load()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to deactivate this record.')
    } finally {
      setSaving(false)
    }
  }

  const activeDrivers = useMemo(() => drivers.filter((driver) => driver.active), [drivers])
  const rows = section === 'users' ? users : section === 'drivers' ? drivers : vehicles
  const canCreate = section !== 'company' && isAdmin

  return (
    <Box>
      <PageHeader
        eyebrow={section === 'company' ? 'YOUR ORGANIZATION' : 'WORKFORCE & FLEET'}
        title={title}
        description={description}
        action={canCreate && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openNew}>{section === 'users' ? 'Invite member' : `Add ${section === 'drivers' ? 'driver' : 'vehicle'}`}</Button>}
      />
      {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {error && <Box sx={{ mb: 2.5 }}><ErrorState message={error} retry={() => { setLoading(true); setError(''); void load() }} /></Box>}

      {section === 'company' ? (
        loading ? <LoadingState /> : company ? (
          <Card className="content-card profile-card">
            <CardContent>
              <Box className="profile-summary">
                <Box className="company-avatar">{company.name.substring(0, 1).toUpperCase()}</Box>
                <Box><Typography variant="h6">{company.name}</Typography><Typography variant="body2" color="text.secondary">Company ID {company.id} · {company.active ? 'Active account' : 'Inactive account'}</Typography></Box>
              </Box>
              <Box component="form" onSubmit={saveCompany} className="profile-form">
                <Typography className="form-section-label">COMPANY INFORMATION</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField required fullWidth label="Company name" value={companyValues.companyName ?? ''} disabled={!isAdmin} onChange={(event) => setCompanyValues((value) => ({ ...value, companyName: event.target.value }))} />
                  <TextField required fullWidth label="Company email" type="email" value={companyValues.email ?? ''} disabled={!isAdmin} onChange={(event) => setCompanyValues((value) => ({ ...value, email: event.target.value }))} />
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField required fullWidth label="Phone number" value={companyValues.phone ?? ''} disabled={!isAdmin} onChange={(event) => setCompanyValues((value) => ({ ...value, phone: event.target.value }))} />
                  <TextField fullWidth label="GST number" value={companyValues.gstNumber ?? ''} disabled={!isAdmin} onChange={(event) => setCompanyValues((value) => ({ ...value, gstNumber: event.target.value }))} />
                </Stack>
                <TextField required fullWidth label="Business address" value={companyValues.address ?? ''} disabled={!isAdmin} onChange={(event) => setCompanyValues((value) => ({ ...value, address: event.target.value }))} />
                {isAdmin && <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}><Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button></Box>}
              </Box>
            </CardContent>
          </Card>
        ) : !error ? <EmptyState title="Company profile unavailable" description="We couldn’t find company details." /> : null
      ) : loading ? <LoadingState /> : rows.length === 0 ? (
        <Card className="content-card"><EmptyState title={`No ${section === 'users' ? 'team members' : section} yet`} description={`Add your first ${section === 'users' ? 'team member' : section === 'drivers' ? 'driver' : 'vehicle'} to get started.`} action={canCreate && <Button variant="contained" onClick={openNew}>Add {section === 'users' ? 'member' : section.slice(0, -1)}</Button>} /></Card>
      ) : (
        <Card className="content-card">
          <Box className="list-toolbar"><Typography variant="body2" color="text.secondary">{rows.length} records</Typography><Chip size="small" variant="outlined" label="Company workspace" /></Box>
          <Box className="table-scroll">
            <Table>
              <TableHead><TableRow>{getColumns(section).map((column) => <TableCell key={column}>{column}</TableCell>)}{isAdmin && <TableCell align="right">Actions</TableCell>}</TableRow></TableHead>
              <TableBody>
                {section === 'users' && users.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell><Typography sx={{ fontWeight: 650 }}>{record.firstName} {record.lastName}</Typography><Typography variant="caption" color="text.secondary">{displayEmail(record.email)}</Typography></TableCell>
                    <TableCell><Chip size="small" label={roleLabel(record.role)} variant="outlined" /></TableCell>
                    <TableCell>{record.driverId ? drivers.find((item) => item.id === record.driverId)?.driverCode ?? `Driver #${record.driverId}` : '—'}</TableCell>
                    <TableCell><Chip size="small" label={record.enabled ? 'Active' : 'Disabled'} color={record.enabled ? 'success' : 'default'} /></TableCell>
                    {isAdmin && <ActionCell onEdit={() => openEdit(record)} onDeactivate={() => setConfirmId(record.id)} />}
                  </TableRow>
                ))}
                {section === 'drivers' && drivers.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell><Typography sx={{ fontWeight: 650 }}>{record.firstName} {record.lastName}</Typography><Typography variant="caption" color="text.secondary">{record.driverCode}</Typography></TableCell>
                    <TableCell>{record.phoneNumber}</TableCell>
                    <TableCell>{record.licenseNumber}</TableCell>
                    <TableCell>{formatDate(record.licenseExpiryDate)}</TableCell>
                    <TableCell><Chip size="small" label={record.active ? 'Active' : 'Inactive'} color={record.active ? 'success' : 'default'} /></TableCell>
                    {isAdmin && <ActionCell onEdit={() => openEdit(record)} onDeactivate={() => setConfirmId(record.id)} />}
                  </TableRow>
                ))}
                {section === 'vehicles' && vehicles.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell><Typography sx={{ fontWeight: 650 }}>{record.vehicleNumber}</Typography><Typography variant="caption" color="text.secondary">{record.vehicleType}</Typography></TableCell>
                    <TableCell>{record.registrationNumber}</TableCell>
                    <TableCell>{record.capacity.toLocaleString()}</TableCell>
                    <TableCell>{formatDate(record.insuranceExpiryDate)}</TableCell>
                    <TableCell><Chip size="small" label={record.active ? 'Active' : 'Inactive'} color={record.active ? 'success' : 'default'} /></TableCell>
                    {isAdmin && <ActionCell onEdit={() => openEdit(record)} onDeactivate={() => setConfirmId(record.id)} />}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Card>
      )}

      {section !== 'company' && (
        <Dialog open={dialogOpen} onClose={() => !saving && setDialogOpen(false)} fullWidth maxWidth="sm">
          <DialogTitle>{editingId ? 'Edit' : 'Add'} {section === 'users' ? 'team member' : section === 'drivers' ? 'driver' : 'vehicle'}</DialogTitle>
          <Box component="form" onSubmit={saveRecord}>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              <Stack spacing={2} sx={{ pt: 1 }}>
                {Object.keys(initialForm[section]).filter((field) => !(section === 'users' && field === 'driverId' && values.role !== 'DRIVER')).map((field) => (
                  <TextField
                    key={field}
                    required={(field !== 'password' || !editingId) && !(field === 'driverId' && values.role !== 'DRIVER')}
                    label={fieldLabels[field]}
                    type={field.includes('ExpiryDate') ? 'date' : field === 'password' ? 'password' : field === 'capacity' ? 'number' : 'text'}
                    value={values[field] ?? ''}
                    onChange={(event) => setValues((current) => ({ ...current, [field]: event.target.value }))}
                    slotProps={{
                      ...(field.includes('ExpiryDate') ? { inputLabel: { shrink: true } } : {}),
                      htmlInput: field === 'capacity' ? { min: 0.01, step: 'any' } : field === 'password' ? { minLength: 8 } : undefined,
                    }}
                    helperText={field === 'password' && editingId ? 'Leave blank to keep the current password.' : field === 'capacity' ? 'Must be greater than zero.' : undefined}
                    select={field === 'role' || field === 'driverId'}
                  >
                    {field === 'role' && (['DISPATCHER', 'DRIVER', 'COMPANY_ADMIN'] as Role[]).map((role) => <MenuItem key={role} value={role}>{roleLabel(role)}</MenuItem>)}
                    {field === 'driverId' && activeDrivers.map((driver) => <MenuItem key={driver.id} value={String(driver.id)}>{driver.firstName} {driver.lastName} · {driver.driverCode}</MenuItem>)}
                  </TextField>
                ))}
                {section === 'users' && values.role === 'DRIVER' && activeDrivers.length === 0 && <Alert severity="warning">Create an active driver before linking a driver account.</Alert>}
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={saving || (section === 'users' && values.role === 'DRIVER' && activeDrivers.length === 0)}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create'}</Button>
            </DialogActions>
          </Box>
        </Dialog>
      )}
      <Dialog open={confirmId !== null} onClose={() => !saving && setConfirmId(null)}>
        <DialogTitle>Deactivate this record?</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Typography color="text.secondary">This action disables the selected {section === 'users' ? 'user' : section === 'drivers' ? 'driver' : 'vehicle'} in your company workspace.</Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setConfirmId(null)}>Cancel</Button><Button color="error" variant="contained" disabled={saving} onClick={() => void deactivate()}>{saving ? 'Working…' : 'Deactivate'}</Button></DialogActions>
      </Dialog>
    </Box>
  )
}

function getColumns(section: ManagementSection): string[] {
  if (section === 'users') return ['Team member', 'Role', 'Linked driver', 'Access']
  if (section === 'drivers') return ['Driver', 'Phone', 'License number', 'License expiry', 'Status']
  return ['Vehicle', 'Registration', 'Capacity', 'Insurance expiry', 'Status']
}

function roleLabel(role: Role): string {
  return role === 'COMPANY_ADMIN' ? 'Company admin' : role === 'DISPATCHER' ? 'Dispatcher' : 'Driver'
}

function ActionCell({ onEdit, onDeactivate }: { onEdit: () => void; onDeactivate: () => void }) {
  return (
    <TableCell align="right">
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <Tooltip title="Edit"><IconButton aria-label="Edit" size="small" onClick={onEdit}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
        <Tooltip title="Deactivate"><IconButton aria-label="Deactivate" size="small" color="error" onClick={onDeactivate}><BlockOutlinedIcon fontSize="small" /></IconButton></Tooltip>
      </Stack>
    </TableCell>
  )
}
