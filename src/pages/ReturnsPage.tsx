import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogTitle, Divider, Grid, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import GpsFixedOutlinedIcon from '@mui/icons-material/GpsFixedOutlined'
import { api, ApiError } from '../api'
import type {
  AssignCustomerReturnInput, AuthUser, CustomerReturn, CustomerReturnLocation,
  CustomerReturnStatus, Driver, Vehicle,
} from '../types'
import { EmptyState, LoadingState, PageHeader } from '../components/common'
import { formatDateTime } from '../utils'

type Props = {
  user: AuthUser
  initialReturnId?: number
}

const returnStatuses: CustomerReturnStatus[] = [
  'REQUESTED', 'APPROVED', 'REJECTED', 'ASSIGNED_FOR_PICKUP',
  'PICKED_UP', 'IN_TRANSIT', 'ARRIVED_AT_DISPATCHER', 'RECEIVED',
]

const returnStatusLabels: Record<CustomerReturnStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ASSIGNED_FOR_PICKUP: 'Assigned for pickup',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  ARRIVED_AT_DISPATCHER: 'Arrived at dispatcher',
  RECEIVED: 'Received',
}

const driverNextStatus: Partial<Record<CustomerReturnStatus, CustomerReturnStatus>> = {
  ASSIGNED_FOR_PICKUP: 'PICKED_UP',
  PICKED_UP: 'IN_TRANSIT',
  IN_TRANSIT: 'ARRIVED_AT_DISPATCHER',
}

function companyReviewStatuses(status: CustomerReturnStatus): CustomerReturnStatus[] {
  if (status === 'REQUESTED') return ['APPROVED', 'REJECTED']
  if (status === 'ARRIVED_AT_DISPATCHER') return ['RECEIVED']
  return []
}

export default function ReturnsPage({ user, initialReturnId }: Props) {
  const isDriver = user.role === 'DRIVER'
  const canManage = user.role === 'COMPANY_ADMIN' || user.role === 'DISPATCHER'
  const [returns, setReturns] = useState<CustomerReturn[]>([])
  const [filter, setFilter] = useState<CustomerReturnStatus | 'ALL'>('ALL')
  const [selected, setSelected] = useState<CustomerReturn | null>(null)
  const [locations, setLocations] = useState<CustomerReturnLocation[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [reviewStatus, setReviewStatus] = useState<CustomerReturnStatus>('APPROVED')
  const [companyNote, setCompanyNote] = useState('')
  const [driverRemarks, setDriverRemarks] = useState('')
  const [assignment, setAssignment] = useState<AssignCustomerReturnInput>({
    driverId: 0,
    vehicleId: 0,
    returnDestinationAddress: '',
  })
  const [loading, setLoading] = useState(true)
  const [locationLoading, setLocationLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadReturns = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = isDriver
        ? await api.driverReturns(user.accessToken)
        : await api.returns(user.accessToken, filter === 'ALL' ? undefined : filter)
      setReturns(result)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load return requests.')
    } finally {
      setLoading(false)
    }
  }, [filter, isDriver, user.accessToken])

  useEffect(() => {
    void Promise.resolve().then(loadReturns)
  }, [loadReturns])

  useEffect(() => {
    if (!canManage) return
    Promise.all([api.drivers(user.accessToken), api.vehicles(user.accessToken)])
      .then(([driverList, vehicleList]) => {
        setDrivers(driverList)
        setVehicles(vehicleList)
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Unable to load assignment options.'))
  }, [canManage, user.accessToken])

  useEffect(() => {
    if (!initialReturnId || loading) return
    const target = returns.find((item) => item.id === initialReturnId)
    if (!target) return
    void Promise.resolve().then(() => {
      setSelected(target)
      setCompanyNote(target.companyNote ?? '')
      setReviewStatus(companyReviewStatuses(target.status)[0] ?? target.status)
      setLocationLoading(!isDriver)
    })
  }, [initialReturnId, isDriver, loading, returns])

  const activeDrivers = useMemo(() => drivers.filter((driver) => driver.active), [drivers])
  const activeVehicles = useMemo(() => vehicles.filter((vehicle) => vehicle.active), [vehicles])

  useEffect(() => {
    if (!selected?.id || isDriver) return
    let active = true
    const returnId = selected.id
    const loadLocations = canManage
      ? api.returnLocations(returnId, user.accessToken)
      : Promise.resolve([])
    void loadLocations
      .then((result) => { if (active) setLocations(result) })
      .catch((caught: unknown) => { if (active) setError(caught instanceof ApiError ? caught.message : 'Unable to load return locations.') })
      .finally(() => { if (active) setLocationLoading(false) })
    return () => { active = false }
  }, [canManage, isDriver, selected?.id, user.accessToken])

  function openReturn(customerReturn: CustomerReturn) {
    setSelected(customerReturn)
    setCompanyNote(customerReturn.companyNote ?? '')
    setReviewStatus(companyReviewStatuses(customerReturn.status)[0] ?? customerReturn.status)
    setDriverRemarks('')
    setLocations([])
    setLocationLoading(!isDriver)
    setAssignment({
      driverId: customerReturn.assignedDriverId ?? 0,
      vehicleId: customerReturn.assignedVehicleId ?? 0,
      returnDestinationAddress: customerReturn.returnDestinationAddress ?? '',
    })
    setError('')
  }

  function replaceReturn(updated: CustomerReturn) {
    setReturns((current) => current.map((item) => item.id === updated.id ? updated : item))
    setSelected(updated)
  }

  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !companyReviewStatuses(selected.status).includes(reviewStatus)) return
    setSaving(true)
    setError('')
    try {
      const updated = await api.updateCustomerReturn(selected.id, {
        status: reviewStatus,
        ...(companyNote.trim() ? { companyNote: companyNote.trim() } : {}),
      }, user.accessToken)
      replaceReturn(updated)
      setCompanyNote(updated.companyNote ?? '')
      setReviewStatus(companyReviewStatuses(updated.status)[0] ?? updated.status)
      setNotice(`Return for ${updated.shipmentNumber} updated.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update the return request.')
    } finally {
      setSaving(false)
    }
  }

  async function assignPickup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !assignment.driverId || !assignment.vehicleId || !assignment.returnDestinationAddress.trim()) return
    setSaving(true)
    setError('')
    try {
      const updated = await api.assignCustomerReturn(selected.id, {
        ...assignment,
        returnDestinationAddress: assignment.returnDestinationAddress.trim(),
      }, user.accessToken)
      replaceReturn(updated)
      setNotice(`Pickup assigned for ${updated.shipmentNumber}.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to assign this return pickup.')
    } finally {
      setSaving(false)
    }
  }

  async function saveDriverStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    const nextStatus = driverNextStatus[selected.status]
    if (!nextStatus) return
    setSaving(true)
    setError('')
    try {
      const saveStep = isDriver ? api.updateDriverReturnStatus : api.platformReturnStep
      const updated = await saveStep(selected.id, {
        status: nextStatus,
        ...(driverRemarks.trim() ? { remarks: driverRemarks.trim() } : {}),
      }, user.accessToken)
      replaceReturn(updated)
      setDriverRemarks('')
      setNotice(`Return status updated to ${returnStatusLabels[updated.status]}.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update return status.')
    } finally {
      setSaving(false)
    }
  }

  async function shareCurrentLocation() {
    if (!selected) return
    if (!navigator.geolocation) {
      setError('Location sharing is not available in this browser.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 10000,
        })
      })
      const location = await api.updateDriverReturnLocation(selected.id, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
      }, user.accessToken)
      const updated = { ...selected, latestLocation: location }
      replaceReturn(updated)
      setNotice('Return pickup location shared.')
    } catch (caught) {
      const locationErrorCode = typeof caught === 'object' && caught !== null && 'code' in caught && typeof caught.code === 'number'
        ? caught.code
        : null
      setError(caught instanceof ApiError ? caught.message : locationErrorCode === 1
        ? 'Allow location access to share your position.'
        : locationErrorCode !== null ? 'Unable to determine your current location.' : 'Unable to share return pickup location.')
    } finally {
      setSaving(false)
    }
  }

  const reviewOptions = selected ? companyReviewStatuses(selected.status) : []
  const nextStatus = selected ? driverNextStatus[selected.status] : undefined

  return (
    <Box>
      <PageHeader
        eyebrow={isDriver ? 'YOUR ROUTE' : 'CUSTOMER SUPPORT'}
        title={isDriver ? 'Return pickups' : 'Customer returns'}
        description={isDriver ? 'Review assigned return pickups, update their journey, and share your location.' : 'Review defect and damage claims, arrange pickups, and track returns.'}
      />
      {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {error && !selected && <Alert severity="error" sx={{ mb: 2.5 }} action={<Button color="inherit" size="small" onClick={() => void loadReturns()}>Try again</Button>}>{error}</Alert>}
      <Card className="content-card">
        <Box className="list-toolbar">
          <Typography variant="body2" color="text.secondary">{returns.length} return requests</Typography>
          {canManage && <TextField
            select
            size="small"
            label="Status"
            value={filter}
            onChange={(event) => setFilter(event.target.value as CustomerReturnStatus | 'ALL')}
            sx={{ width: 220 }}
          >
            <MenuItem value="ALL">All statuses</MenuItem>
            {returnStatuses.map((status) => <MenuItem key={status} value={status}>{returnStatusLabels[status]}</MenuItem>)}
          </TextField>}
        </Box>
        {loading ? <LoadingState label="Loading returns…" /> : returns.length === 0 ? (
          <EmptyState
            title={isDriver ? 'No return pickups assigned' : 'No return requests'}
            description={isDriver ? 'Approved returns assigned to you will appear here.' : 'Customer return requests for damaged or defective shipments will appear here.'}
          />
        ) : (
          <Grid container spacing={1.5} sx={{ p: 2 }}>
            {returns.map((item) => (
              <Grid key={item.id} size={{ xs: 12, md: 6 }}>
                <Card className="concern-card" component="button" type="button" onClick={() => openReturn(item)}>
                  <CardContent>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 750 }}>{item.shipmentNumber}</Typography>
                        <Typography variant="caption" color="text.secondary">{item.reason} · Requested {formatDateTime(item.createdAt)}</Typography>
                      </Box>
                      <ReturnStatusChip status={item.status} />
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 1.2 }} className="concern-description">{item.description}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                      {isDriver ? `${item.returnPickupAddress} → ${item.returnDestinationAddress ?? 'Destination pending'}` : item.customerName}
                    </Typography>
                    {item.assignedDriverName && <Typography variant="caption" color="text.secondary">Driver: {item.assignedDriverName} · {item.assignedVehicleNumber ?? 'No vehicle'}</Typography>}
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Card>

      <Dialog open={Boolean(selected)} onClose={() => !saving && setSelected(null)} fullWidth maxWidth="md">
        {selected && <>
          <DialogTitle>Return · {selected.shipmentNumber}</DialogTitle>
          <Box sx={{ px: 3, pb: 1 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
              <Typography variant="body2" color="text.secondary">{selected.reason} · {selected.customerName}</Typography>
              <ReturnStatusChip status={selected.status} />
            </Stack>
          </Box>
          <Box sx={{ px: 3, pb: 2, overflowY: 'auto' }}>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, md: 7 }}>
                <Stack spacing={2}>
                  <Box><Typography className="eyebrow">CUSTOMER DESCRIPTION</Typography><Typography sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{selected.description}</Typography></Box>
                  <Box><Typography className="eyebrow">PICKUP ADDRESS</Typography><Typography sx={{ mt: 0.5 }}>{selected.returnPickupAddress}</Typography></Box>
                  <Box><Typography className="eyebrow">RETURN DESTINATION</Typography><Typography sx={{ mt: 0.5 }}>{selected.returnDestinationAddress ?? 'Not assigned yet'}</Typography></Box>
                  <Box><Typography className="eyebrow">COMPANY NOTE</Typography><Typography sx={{ mt: 0.5 }}>{selected.companyNote ?? 'No company note yet.'}</Typography></Box>
                  <Divider />
                  <Box>
                    <Typography variant="h6">Return history</Typography>
                    {selected.timeline.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No status history is available.</Typography> : (
                      <Box className="timeline" sx={{ mt: 1 }}>
                        {selected.timeline.map((event, index) => (
                          <Box className="timeline-item" key={`${event.changedAt}-${event.newStatus}-${index}`}>
                            <span className={`timeline-dot ${index === selected.timeline.length - 1 ? 'current' : ''}`} />
                            <Box className="timeline-content">
                              <Typography sx={{ fontWeight: 650 }}>
                                {event.oldStatus ? `${returnStatusLabels[event.oldStatus]} → ` : ''}{returnStatusLabels[event.newStatus]}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">{formatDateTime(event.changedAt)} · {event.actorName}</Typography>
                              {event.remarks && <Typography variant="body2" sx={{ mt: 0.5 }}>{event.remarks}</Typography>}
                            </Box>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                </Stack>
              </Grid>
              <Grid size={{ xs: 12, md: 5 }}>
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="h6">Location updates</Typography>
                    {locationLoading ? <LoadingState label="Loading location history…" />
                      : locations.length === 0 && !selected.latestLocation
                        ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No return location updates yet.</Typography>
                        : <Stack spacing={1.2} sx={{ mt: 1 }}>
                          {selected.latestLocation && <Card variant="outlined" sx={{ p: 1.5 }}>
                            <Typography variant="body2" sx={{ fontWeight: 650 }}>Latest driver location</Typography>
                            <Typography variant="body2" color="text.secondary">
                              {selected.latestLocation.latitude.toFixed(5)}, {selected.latestLocation.longitude.toFixed(5)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">{formatDateTime(selected.latestLocation.recordedAt)}</Typography>
                            {selected.latestLocation.estimatedArrivalAt && <Typography variant="caption" sx={{ display: 'block' }}>ETA {formatDateTime(selected.latestLocation.estimatedArrivalAt)}</Typography>}
                          </Card>}
                          {locations.map((location, index) => <Box key={`${location.recordedAt}-${index}`} className="assignment-history-row">
                            <span className="timeline-dot" />
                            <Box>
                              <Typography variant="body2">{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</Typography>
                              <Typography variant="caption" color="text.secondary">{formatDateTime(location.recordedAt)}{location.estimatedArrivalAt ? ` · ETA ${formatDateTime(location.estimatedArrivalAt)}` : ''}</Typography>
                            </Box>
                          </Box>)}
                        </Stack>}
                  </Box>
                </Stack>
              </Grid>
            </Grid>

            {canManage && reviewOptions.length > 0 && <Box component="form" onSubmit={(event) => void saveReview(event)} sx={{ mt: 2.5 }}>
              <Divider sx={{ mb: 2 }} />
              <Stack spacing={1.5}>
                <Typography variant="h6">Review request</Typography>
                <TextField required select fullWidth label="Decision" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value as CustomerReturnStatus)}>
                  {reviewOptions.map((status) => <MenuItem key={status} value={status}>{returnStatusLabels[status]}</MenuItem>)}
                </TextField>
                <TextField fullWidth multiline minRows={2} label="Company note (optional)" slotProps={{ htmlInput: { maxLength: 2000 } }} value={companyNote} onChange={(event) => setCompanyNote(event.target.value)} />
                <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving…' : 'Save review'}</Button>
              </Stack>
            </Box>}

            {canManage && (selected.status === 'APPROVED' || selected.status === 'ASSIGNED_FOR_PICKUP') && <Box component="form" onSubmit={(event) => void assignPickup(event)} sx={{ mt: 2.5 }}>
              <Divider sx={{ mb: 2 }} />
              <Stack spacing={1.5}>
                <Typography variant="h6">{selected.assignedDriverId ? 'Reassign pickup' : 'Assign pickup'}</Typography>
                <TextField required select fullWidth label="Driver" value={assignment.driverId || ''} onChange={(event) => setAssignment((current) => ({ ...current, driverId: Number(event.target.value) }))}>
                  {activeDrivers.map((driver) => <MenuItem key={driver.id} value={driver.id}>{driver.firstName} {driver.lastName} · {driver.driverCode}</MenuItem>)}
                </TextField>
                <TextField required select fullWidth label="Vehicle" value={assignment.vehicleId || ''} onChange={(event) => setAssignment((current) => ({ ...current, vehicleId: Number(event.target.value) }))}>
                  {activeVehicles.map((vehicle) => <MenuItem key={vehicle.id} value={vehicle.id}>{vehicle.vehicleNumber} · {vehicle.vehicleType}</MenuItem>)}
                </TextField>
                <TextField required fullWidth label="Return destination" slotProps={{ htmlInput: { maxLength: 1000 } }} value={assignment.returnDestinationAddress} onChange={(event) => setAssignment((current) => ({ ...current, returnDestinationAddress: event.target.value }))} />
                {(activeDrivers.length === 0 || activeVehicles.length === 0) && <Alert severity="warning">An active driver and vehicle are required for pickup assignment.</Alert>}
                <Button type="submit" variant="contained" disabled={saving || !assignment.driverId || !assignment.vehicleId || !assignment.returnDestinationAddress.trim()}>{saving ? 'Assigning…' : 'Save assignment'}</Button>
              </Stack>
            </Box>}

            {(isDriver || user.platformOperator) && nextStatus && <Box component="form" onSubmit={(event) => void saveDriverStatus(event)} sx={{ mt: 2.5 }}>
              <Divider sx={{ mb: 2 }} />
              <Stack spacing={1.5}>
                <Typography variant="h6">{isDriver ? 'Update pickup' : 'Record the driver\u2019s step'}</Typography>
                <TextField fullWidth multiline minRows={2} label="Remarks (optional)" slotProps={{ htmlInput: { maxLength: 1000 } }} value={driverRemarks} onChange={(event) => setDriverRemarks(event.target.value)} />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <Button type="submit" variant="contained" endIcon={<ArrowForwardRoundedIcon />} disabled={saving}>
                    {saving ? 'Updating…' : `Update to ${returnStatusLabels[nextStatus]}`}
                  </Button>
                  {isDriver && selected.status !== 'ARRIVED_AT_DISPATCHER' && <Button variant="outlined" startIcon={<GpsFixedOutlinedIcon />} onClick={() => void shareCurrentLocation()} disabled={saving}>
                    Share location
                  </Button>}
                </Stack>
              </Stack>
            </Box>}
            {isDriver && selected.status === 'ARRIVED_AT_DISPATCHER' && <Alert severity="success" sx={{ mt: 2.5 }}>Return delivered to the dispatcher. Awaiting company receipt confirmation.</Alert>}
          </Box>
          <Box sx={{ px: 3, py: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
            <Button onClick={() => setSelected(null)} disabled={saving}>Close</Button>
          </Box>
        </>}
      </Dialog>
    </Box>
  )
}

function ReturnStatusChip({ status }: { status: CustomerReturnStatus }) {
  const color = status === 'RECEIVED' ? 'success'
    : status === 'REJECTED' ? 'error'
      : status === 'IN_TRANSIT' || status === 'APPROVED' || status === 'ASSIGNED_FOR_PICKUP' ? 'info'
        : 'warning'
  return <Chip size="small" color={color} label={returnStatusLabels[status]} />
}
