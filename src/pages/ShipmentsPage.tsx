import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, InputAdornment,
  DialogTitle, Divider, Grid, IconButton, MenuItem, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Tooltip, Typography, Pagination,
} from '@mui/material'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined'
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined'
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined'
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined'
import GpsFixedOutlinedIcon from '@mui/icons-material/GpsFixedOutlined'
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined'
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { api, ApiError } from '../api'
import type {
  AssignmentInput, AuthUser, CustomerShipmentInvitationEvent, DeliveryExceptionInput,
  DispatchAvailability, DocumentType, Driver, DriverLocation, ProofOfDelivery, Shipment,
  ShipmentAssignmentHistory, ShipmentDocument, ShipmentInput, ShipmentStatus, TrackingInfo, Vehicle,
} from '../types'
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusChip } from '../components/common'
import LiveMap, { type LiveMapPoint, type LiveMapRoute } from '../components/LiveMap'
import { formatDate, formatDateTime, isLocationStale } from '../utils'

type Props = {
  user: AuthUser
  shipmentId?: number
  create?: boolean
  onNavigate: (page: string) => void
}

const initialShipment: ShipmentInput = {
  customerName: '', customerPhone: '', pickupAddress: '', deliveryAddress: '',
  weight: 0, description: '', remarks: '', estimatedDeliveryDate: '',
}
const statusNames: Record<ShipmentStatus, string> = {
  CREATED: 'Created', ASSIGNED: 'Assigned', ACCEPTED: 'Accepted', PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
}

function normalizeE164Phone(value: string): string {
  return value.replace(/[\s()-]/g, '')
}

function isE164Phone(value: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(value)
}

function toIsoDateTime(value: string): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

export default function ShipmentsPage({ user, shipmentId, create = false, onNavigate }: Props) {
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(0)
  const [pageSize, setPageSize] = useState(20)
  const [detail, setDetail] = useState<Shipment | null>(null)
  const [tracking, setTracking] = useState<TrackingInfo | null>(null)
  const [trackingError, setTrackingError] = useState('')
  const [liveLocationSharing, setLiveLocationSharing] = useState(false)
  const [etaInput, setEtaInput] = useState('')
  const [documents, setDocuments] = useState<ShipmentDocument[]>([])
  const [assignmentHistory, setAssignmentHistory] = useState<ShipmentAssignmentHistory[]>([])
  const [availability, setAvailability] = useState<DispatchAvailability | null>(null)
  const [deliveryProof, setDeliveryProof] = useState<ProofOfDelivery | null>(null)
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<ShipmentInput>({ ...initialShipment })
  const [assignmentOpen, setAssignmentOpen] = useState(false)
  const [assignment, setAssignment] = useState<AssignmentInput>({ driverId: 0, vehicleId: 0, remarks: '' })
  const [statusOpen, setStatusOpen] = useState(false)
  const [nextStatus, setNextStatus] = useState<ShipmentStatus>('ACCEPTED')
  const [remarks, setRemarks] = useState('')
  const [deliveryOtp, setDeliveryOtp] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [documentType, setDocumentType] = useState<DocumentType>('PICKUP_PROOF')
  const [file, setFile] = useState<File | null>(null)
  const [exceptionOpen, setExceptionOpen] = useState(false)
  const [exceptionForm, setExceptionForm] = useState<DeliveryExceptionInput>({ reason: '', remarks: '' })
  const [proofOpen, setProofOpen] = useState(false)
  const [recipientName, setRecipientName] = useState('')
  const [deliveryDocumentId, setDeliveryDocumentId] = useState(0)
  const [signatureDocumentId, setSignatureDocumentId] = useState<number | ''>('')
  const [contactOpen, setContactOpen] = useState(false)
  const [customerPhone, setCustomerPhone] = useState('')
  const [invitationLogsOpen, setInvitationLogsOpen] = useState(false)
  const [invitationLogs, setInvitationLogs] = useState<CustomerShipmentInvitationEvent[]>([])
  const [invitationLogsLoading, setInvitationLogsLoading] = useState(false)
  const locationWatchId = useRef<number | null>(null)
  const lastLocationSentAt = useRef(0)
  const etaInputRef = useRef('')

  const isDriver = user.role === 'DRIVER'
  const canManage = user.role === 'COMPANY_ADMIN' || user.role === 'DISPATCHER'

  const loadList = useCallback(async () => {
    try {
      const result = await api.shipments(user.accessToken, currentPage, pageSize)
      setShipments(result.content)
      setTotalPages(result.totalPages)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load shipments.')
    } finally {
      setLoading(false)
    }
  }, [currentPage, pageSize, user.accessToken])

  const loadDetail = useCallback(async () => {
    if (!shipmentId) return
    try {
      const [shipment, docs, history] = await Promise.all([
        api.shipment(shipmentId, user.accessToken),
        api.documents(shipmentId, user.accessToken),
        api.shipmentAssignmentHistory(shipmentId, user.accessToken),
      ])
      setDetail(shipment)
      setDocuments(docs)
      setAssignmentHistory(history)
      try {
        setTracking(await api.staffTracking(shipment.shipmentNumber, user.accessToken))
        setTrackingError('')
      } catch (caught) {
        setTracking(null)
        setTrackingError(caught instanceof ApiError ? caught.message : 'Live location is temporarily unavailable.')
      }
      setDeliveryProof(null)
      if (shipment.status === 'DELIVERED') {
        try {
          setDeliveryProof(await api.proofOfDelivery(shipmentId, user.accessToken))
        } catch (caught) {
          if (!(caught instanceof ApiError && caught.status === 404)) throw caught
        }
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load shipment details.')
    } finally {
      setLoading(false)
    }
  }, [shipmentId, user.accessToken])

  useEffect(() => () => {
    if (locationWatchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(locationWatchId.current)
    }
  }, [])

  useEffect(() => {
    if (detail?.status === 'DELIVERED' || detail?.status === 'CANCELLED') stopLiveLocation()
  }, [detail?.status])

  const trackingShipmentNumber = detail?.shipmentNumber
  useEffect(() => {
    if (!trackingShipmentNumber) return
    const refreshTracking = async () => {
      try {
        setTracking(await api.staffTracking(trackingShipmentNumber, user.accessToken))
        setTrackingError('')
      } catch (caught) {
        setTrackingError(caught instanceof ApiError ? caught.message : 'Live location is temporarily unavailable.')
      }
    }
    const intervalId = window.setInterval(() => void refreshTracking(), 15000)
    return () => window.clearInterval(intervalId)
  }, [trackingShipmentNumber, user.accessToken])

  const shipmentMapPoints = useMemo<LiveMapPoint[]>(() => {
    const latest = tracking?.latestLocation
    if (!latest || !detail) return []
    return [{
      id: String(detail.id),
      title: detail.shipmentNumber,
      subtitle: `${statusNames[detail.status]}${detail.assignedDriverName ? ` · ${detail.assignedDriverName}` : ''}`,
      latitude: latest.latitude,
      longitude: latest.longitude,
      recordedAt: latest.recordedAt,
      estimatedArrivalAt: latest.estimatedArrivalAt,
      stale: isLocationStale(latest.recordedAt),
    }]
  }, [detail, tracking])

  const shipmentMapRoutes = useMemo<LiveMapRoute[]>(() => {
    const locations = tracking?.locationHistory ?? []
    return locations.length > 1
      ? [{ id: String(detail?.id ?? 'shipment'), positions: [...locations].reverse().map(({ latitude, longitude }) => [latitude, longitude] as [number, number]) }]
      : []
  }, [detail?.id, tracking])

  useEffect(() => {
    void Promise.resolve().then(() => {
      if (shipmentId) return loadDetail()
      if (!create) return loadList()
      return undefined
    })
  }, [shipmentId, create, loadDetail, loadList])

  useEffect(() => {
    if (!canManage) return
    Promise.all([api.drivers(user.accessToken), api.vehicles(user.accessToken), api.dispatchAvailability(user.accessToken)])
      .then(([driverList, vehicleList, dispatchAvailability]) => {
        setDrivers(driverList)
        setVehicles(vehicleList)
        setAvailability(dispatchAvailability)
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Unable to load assignment options.'))
  }, [canManage, user.accessToken])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return shipments
    return shipments.filter((shipment) =>
      [shipment.shipmentNumber, shipment.customerName, shipment.pickupAddress, shipment.deliveryAddress, shipment.status]
        .some((value) => value.toLowerCase().includes(query)),
    )
  }, [search, shipments])

  const selectableDrivers = drivers.filter((driver) => driver.active && (
    availability?.drivers.some((item) => item.id === driver.id && item.available)
    || driver.id === detail?.assignedDriverId
  ))
  const selectableVehicles = vehicles.filter((vehicle) => vehicle.active && (
    availability?.vehicles.some((item) => item.id === vehicle.id && item.available)
    || vehicle.id === detail?.assignedVehicleId
  ))

  async function submitShipment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const customerPhone = normalizeE164Phone(form.customerPhone)
    if (!isE164Phone(customerPhone)) {
      setError('Enter the receiver phone in E.164 format, including the +country code (for example, +919876543210).')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.createShipment({ ...form, customerPhone }, user.accessToken)
      onNavigate('shipment-created')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to create shipment.')
    } finally {
      setSaving(false)
    }
  }

  async function inviteCustomer() {
    if (!detail) return
    if (!isE164Phone(normalizeE164Phone(detail.customerPhone))) {
      setError(`This shipment's saved receiver phone (${detail.customerPhone}) is not in E.164 format. Update it using Edit receiver, then retry the invitation.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      const invitation = await api.inviteShipmentCustomer(detail.id, user.accessToken)
      setNotice(invitation.linkedAutomatically
        ? 'The receiver already has a verified customer account. This shipment was linked automatically.'
        : `A one-time invitation was sent to the receiver.${invitation.expiresAt ? ` It expires ${formatDateTime(invitation.expiresAt)}.` : ''}`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to invite the shipment receiver.')
    } finally {
      setSaving(false)
    }
  }

  async function updateCustomerContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    const phone = customerPhone.trim()
    if (!isE164Phone(phone)) {
      setError('Enter the receiver phone in E.164 format, including + and the country code.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.updateShipmentCustomerContact(detail.id, { customerPhone: phone }, user.accessToken)
      setContactOpen(false)
      setNotice('Receiver phone updated. If it matches an existing verified customer account, the shipment was linked automatically.')
      await loadDetail()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update the receiver phone.')
    } finally {
      setSaving(false)
    }
  }

  async function showInvitationLogs() {
    if (!detail) return
    setInvitationLogsOpen(true)
    setInvitationLogsLoading(true)
    setError('')
    try {
      setInvitationLogs(await api.shipmentInvitationLogs(detail.id, user.accessToken))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load invitation history.')
    } finally {
      setInvitationLogsLoading(false)
    }
  }

  async function submitDeliveryException(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    setSaving(true)
    setError('')
    try {
      await api.deliveryException(detail.id, exceptionForm, user.accessToken)
      setExceptionOpen(false)
      setExceptionForm({ reason: '', remarks: '' })
      setNotice('Delivery exception recorded.')
      await loadDetail()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to record the delivery exception.')
    } finally {
      setSaving(false)
    }
  }

  async function shareCurrentLocation() {
    if (!detail) return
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
        })
      })
      const location = await api.updateTrackingLocation({
        shipmentId: detail.id,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
        estimatedArrivalAt: toIsoDateTime(etaInput),
      }, user.accessToken)
      recordLocation(location)
      setNotice('Your current location was shared for this shipment.')
    } catch (caught) {
      if (caught instanceof ApiError) setError(caught.message)
      else if (caught instanceof GeolocationPositionError) {
        setError(caught.code === GeolocationPositionError.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location access in your browser to share an update.'
          : 'Unable to get your current location. Check your device location settings and try again.')
      } else setError('Unable to share your current location.')
    } finally {
      setSaving(false)
    }
  }

  function recordLocation(location: DriverLocation) {
    setTracking((current) => current ? {
      ...current,
      latestLocation: location,
      locationHistory: [location, ...(current.locationHistory ?? []).filter((item) => item.recordedAt !== location.recordedAt)].slice(0, 20),
    } : current)
  }

  function stopLiveLocation() {
    if (locationWatchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(locationWatchId.current)
      locationWatchId.current = null
    }
    setLiveLocationSharing(false)
  }

  function startLiveLocation() {
    if (!detail) return
    if (!navigator.geolocation) {
      setError('Location sharing is not available in this browser.')
      return
    }
    setError('')
    lastLocationSentAt.current = 0
    try {
      locationWatchId.current = navigator.geolocation.watchPosition(
        (position) => {
          const now = Date.now()
          if (now - lastLocationSentAt.current < 15000) return
          lastLocationSentAt.current = now
          void api.updateTrackingLocation({
            shipmentId: detail.id,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy,
            estimatedArrivalAt: toIsoDateTime(etaInputRef.current),
          }, user.accessToken).then(recordLocation).catch((caught: unknown) => {
            setError(caught instanceof ApiError ? caught.message : 'Unable to send live location.')
            stopLiveLocation()
          })
        },
        (positionError) => {
          setError(positionError.code === GeolocationPositionError.PERMISSION_DENIED
            ? 'Location permission was denied. Allow location access in your browser to share live updates.'
            : 'Unable to get your current location. Check your device location settings and try again.')
          stopLiveLocation()
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
      )
      setLiveLocationSharing(true)
      setNotice('Live location sharing started. Updates are sent at most every 15 seconds.')
    } catch {
      setError('Unable to start live location sharing.')
    }
  }

  async function saveDeliveryProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail || !deliveryDocumentId || !recipientName.trim()) return
    setSaving(true)
    setError('')
    try {
      const proof = await api.createProofOfDelivery(detail.id, {
        deliveryDocumentId,
        signatureDocumentId: signatureDocumentId || undefined,
        recipientName: recipientName.trim(),
      }, user.accessToken)
      setDeliveryProof(proof)
      setProofOpen(false)
      setNotice('Proof of delivery recorded.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to record proof of delivery.')
    } finally {
      setSaving(false)
    }
  }

  async function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    setSaving(true)
    setError('')
    try {
      await api.assignShipment(detail.id, assignment, user.accessToken)
      setAssignmentOpen(false)
      setNotice('Shipment assigned successfully.')
      await loadDetail()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to assign this shipment.')
    } finally {
      setSaving(false)
    }
  }

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail) return
    if (nextStatus === 'DELIVERED' && !/^\d{6}$/.test(deliveryOtp)) {
      setError('Enter the six-digit delivery code provided by the receiver.')
      return
    }
    if (nextStatus === 'DELIVERED' && !documents.some((item) => item.documentType === 'DELIVERY_PROOF')) {
      setError('Upload a delivery proof document before marking this shipment delivered.')
      return
    }
    if (nextStatus === 'DELIVERED' && !documents.some((item) => item.documentType === 'SIGNATURE')) {
      setError('Upload the customer signature before marking this shipment delivered.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.updateShipmentStatus(detail.id, {
        status: nextStatus,
        remarks,
        deliveryOtp: deliveryOtp || undefined,
      }, user.accessToken)
      setStatusOpen(false)
      setNotice(`Shipment status updated to ${statusNames[nextStatus]}.`)
      await loadDetail()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to update shipment status.')
    } finally {
      setSaving(false)
    }
  }

  async function uploadProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detail || !file) return
    const extension = file.name.toLowerCase().split('.').pop()
    const validExtension = ['jpg', 'jpeg', 'png', 'pdf'].includes(extension ?? '')
    const validMimeType = ['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)
    const validType = validExtension && (!file.type || validMimeType)
    if (!validType) {
      setError('Choose a JPG, PNG, or PDF file.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('The selected file is larger than the 10 MB limit.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.uploadDocument(detail.id, documentType, file, user.accessToken)
      setUploadOpen(false)
      setFile(null)
      setNotice('Document uploaded successfully.')
      await loadDetail()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to upload this document.')
    } finally {
      setSaving(false)
    }
  }

  async function downloadDocument(document: ShipmentDocument) {
    try {
      const blob = await api.downloadDocument(document.id, user.accessToken)
      const url = URL.createObjectURL(blob)
      const anchor = window.document.createElement('a')
      anchor.href = url
      anchor.download = document.originalFileName
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to download document.')
    }
  }

  async function deleteDocument(document: ShipmentDocument) {
    if (!window.confirm(`Delete ${document.originalFileName}?`)) return
    try {
      await api.deleteDocument(document.id, user.accessToken)
      setDocuments((current) => current.filter((item) => item.id !== document.id))
      setNotice('Document deleted.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to delete document.')
    }
  }

  if (create) {
    return (
      <Box>
        <Button className="back-button" startIcon={<ArrowBackRoundedIcon />} onClick={() => onNavigate('shipments')}>Back to shipments</Button>
        <PageHeader eyebrow="SHIPMENT MANAGEMENT" title="Create shipment" description="Capture the delivery details to get this shipment moving." />
        {error && <Box sx={{ mb: 2 }}><ErrorState message={error} /></Box>}
        <Card className="content-card form-card">
          <CardContent>
            <Box component="form" onSubmit={submitShipment}>
              <Typography className="form-section-label">CUSTOMER DETAILS</Typography>
              <Grid container spacing={2.2}>
                <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth label="Customer name" value={form.customerName} onChange={(event) => setForm((current) => ({ ...current, customerName: event.target.value }))} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth type="tel" label="Receiver phone (E.164)" placeholder="+919876543210" autoComplete="tel" helperText="Include + and the country calling code; e.g. +919876543210." value={form.customerPhone} onChange={(event) => setForm((current) => ({ ...current, customerPhone: event.target.value }))} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth multiline minRows={2} label="Pickup address" value={form.pickupAddress} onChange={(event) => setForm((current) => ({ ...current, pickupAddress: event.target.value }))} /></Grid>
                <Grid size={{ xs: 12, sm: 6 }}><TextField required fullWidth multiline minRows={2} label="Delivery address" value={form.deliveryAddress} onChange={(event) => setForm((current) => ({ ...current, deliveryAddress: event.target.value }))} /></Grid>
                <Grid size={{ xs: 12, sm: 4 }}><TextField required fullWidth type="number" label="Weight" slotProps={{ htmlInput: { min: 0.01, step: 'any' } }} value={form.weight || ''} onChange={(event) => setForm((current) => ({ ...current, weight: Number(event.target.value) }))} /></Grid>
                <Grid size={{ xs: 12, sm: 4 }}><TextField required fullWidth type="date" label="Estimated delivery" slotProps={{ inputLabel: { shrink: true } }} value={form.estimatedDeliveryDate} onChange={(event) => setForm((current) => ({ ...current, estimatedDeliveryDate: event.target.value }))} /></Grid>
                <Grid size={{ xs: 12, sm: 4 }}><TextField fullWidth label="Shipment description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></Grid>
                <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} label="Internal remarks (optional)" value={form.remarks} onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))} /></Grid>
              </Grid>
              <Box className="form-actions"><Button onClick={() => onNavigate('shipments')}>Cancel</Button><Button type="submit" variant="contained" disabled={saving}>{saving ? 'Creating…' : 'Create shipment'}</Button></Box>
            </Box>
          </CardContent>
        </Card>
      </Box>
    )
  }

  if (shipmentId) {
    if (loading) return <LoadingState label="Loading shipment details…" />
    if (error && !detail) return <Box><Button className="back-button" startIcon={<ArrowBackRoundedIcon />} onClick={() => onNavigate('shipments')}>Back to shipments</Button><ErrorState message={error} retry={() => { setLoading(true); setError(''); void loadDetail() }} /></Box>
    if (!detail) return null
    const statusChoices = allowedStatusChoices(detail.status, user.role)
    return (
      <Box>
        <Button className="back-button" startIcon={<ArrowBackRoundedIcon />} onClick={() => onNavigate('shipments')}>Back to shipments</Button>
        <PageHeader
          eyebrow={`SHIPMENT · ${detail.shipmentNumber}`}
          title={detail.customerName}
          description={`Created ${formatDateTime(detail.createdAt)}`}
          action={<Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            {canManage && detail.status !== 'DELIVERED' && detail.status !== 'CANCELLED' && <Button variant="outlined" startIcon={<AssignmentIndOutlinedIcon />} onClick={() => {
              setError('')
              setAssignment({ driverId: detail.assignedDriverId ?? 0, vehicleId: detail.assignedVehicleId ?? 0, remarks: '' })
              setAssignmentOpen(true)
            }}>{detail.assignedDriverId ? 'Reassign' : 'Assign'}</Button>}
            {canManage && <>
              {detail.status !== 'DELIVERED' && detail.status !== 'CANCELLED' && <>
              <Button variant="outlined" disabled={saving} onClick={() => { setCustomerPhone(detail.customerPhone); setError(''); setContactOpen(true) }}>Edit receiver</Button>
              <Button variant="outlined" startIcon={<PersonAddAlt1OutlinedIcon />} disabled={saving} onClick={() => void inviteCustomer()}>Invite receiver</Button>
              </>}
              <Button variant="text" startIcon={<HistoryOutlinedIcon />} disabled={saving} onClick={() => void showInvitationLogs()}>Invitation history</Button>
            </>}
            {isDriver && detail.status !== 'DELIVERED' && detail.status !== 'CANCELLED' && <>
              <Button variant="outlined" startIcon={<GpsFixedOutlinedIcon />} disabled={saving || liveLocationSharing} onClick={() => void shareCurrentLocation()}>Share location</Button>
              <Button variant={liveLocationSharing ? 'contained' : 'outlined'} color={liveLocationSharing ? 'error' : 'primary'} disabled={saving} onClick={() => liveLocationSharing ? stopLiveLocation() : startLiveLocation()}>
                {liveLocationSharing ? 'Stop live sharing' : 'Start live sharing'}
              </Button>
            </>}
            {user.role === 'COMPANY_ADMIN' && detail.status === 'OUT_FOR_DELIVERY' && documents.some((item) => item.documentType === 'DELIVERY_PROOF') && <Button variant="outlined" color="warning" startIcon={<ReportProblemOutlinedIcon />} onClick={() => { setError(''); setExceptionOpen(true) }}>Approve delivery exception</Button>}
            {statusChoices.length > 0 && <Button variant="contained" endIcon={<ArrowForwardRoundedIcon />} onClick={() => {
              setError('')
              setNextStatus(statusChoices[0])
              setRemarks('')
              setDeliveryOtp('')
              setStatusOpen(true)
            }}>{statusChoices[0] === 'CANCELLED' ? 'Cancel shipment' : `Update to ${statusNames[statusChoices[0]]}`}</Button>}
            {detail.status === 'DELIVERED' && !deliveryProof && <Button variant="outlined" startIcon={<HistoryOutlinedIcon />} onClick={() => {
              const deliveryDocument = documents.find((item) => item.documentType === 'DELIVERY_PROOF')
              const signatureDocument = documents.find((item) => item.documentType === 'SIGNATURE')
              setDeliveryDocumentId(deliveryDocument?.id ?? 0)
              setSignatureDocumentId(signatureDocument?.id ?? '')
              setRecipientName(detail.customerName)
              setProofOpen(true)
            }}>Record proof of delivery</Button>}
            <Button variant="outlined" startIcon={<CloudUploadOutlinedIcon />} onClick={() => {
              setError('')
              setDocumentType(detail.status === 'PICKED_UP' ? 'PICKUP_PROOF' : detail.status === 'OUT_FOR_DELIVERY' ? 'DELIVERY_PROOF' : 'PICKUP_PROOF')
              setUploadOpen(true)
            }}>Upload proof</Button>
          </Stack>}
        />
        {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
        {error && <Box sx={{ mb: 2.5 }}><ErrorState message={error} /></Box>}
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 8 }}>
            <Card className="content-card shipment-detail-card">
              <CardContent>
                <Box className="detail-topline"><Box><Typography className="eyebrow">CURRENT STATUS</Typography><StatusChip status={detail.status} /></Box><Typography color="text.secondary" variant="body2">Estimated delivery · {formatDate(detail.estimatedDeliveryDate)}</Typography></Box>
                <Divider sx={{ my: 2.5 }} />
                <Box className="route-summary">
                  <Box className="route-stop"><span className="route-pin pickup"><PlaceOutlinedIcon fontSize="small" /></span><Box><Typography className="eyebrow">PICKUP</Typography><Typography sx={{ fontWeight: 650 }}>{detail.pickupAddress}</Typography></Box></Box>
                  <Box className="route-connector" />
                  <Box className="route-stop"><span className="route-pin delivery"><PlaceOutlinedIcon fontSize="small" /></span><Box><Typography className="eyebrow">DELIVERY</Typography><Typography sx={{ fontWeight: 650 }}>{detail.deliveryAddress}</Typography></Box></Box>
                </Box>
                <Divider sx={{ my: 2.5 }} />
                <Grid container spacing={2}>
                  <DetailValue label="Customer phone" value={detail.customerPhone} />
                  <DetailValue label="Shipment weight" value={`${detail.weight.toLocaleString()} kg`} />
                  <DetailValue label="Assigned driver" value={detail.assignedDriverName ?? 'Not assigned'} />
                  <DetailValue label="Assigned vehicle" value={detail.assignedVehicleNumber ?? 'Not assigned'} />
                  <DetailValue label="Description" value={detail.description || '—'} />
                </Grid>
              </CardContent>
            </Card>
            {!['DELIVERED', 'CANCELLED'].includes(detail.status) && <Card className="content-card" sx={{ mt: 2.5 }}>
              <Box className="card-heading">
                <Box>
                  <Typography variant="h6">Live shipment map</Typography>
                  <Typography variant="body2" color="text.secondary">Latest driver GPS position and recent location trail.</Typography>
                </Box>
                {isDriver && detail.status !== 'DELIVERED' && detail.status !== 'CANCELLED' && (
                  <TextField
                    type="datetime-local"
                    size="small"
                    label="Estimated arrival"
                    value={etaInput}
                    onChange={(event) => {
                      etaInputRef.current = event.target.value
                      setEtaInput(event.target.value)
                    }}
                    slotProps={{ inputLabel: { shrink: true } }}
                    helperText="Included with your next location update."
                  />
                )}
              </Box>
              <CardContent sx={{ pt: 0 }}>
                {trackingError && <Alert severity="warning" sx={{ mb: 1.5 }}>{trackingError}</Alert>}
                <LiveMap points={shipmentMapPoints} routes={shipmentMapRoutes} height={380} />
              </CardContent>
            </Card>}
            {detail.status === 'OUT_FOR_DELIVERY' && <Alert severity="info" sx={{ mt: 2 }}>
              To confirm delivery, upload a delivery proof document, then enter the receiver’s six-digit code when updating the status. The receiver can see their code only in the customer portal.
            </Alert>}
            <Card className="content-card" sx={{ mt: 2.5 }}>
              <Box className="card-heading"><Box><Typography variant="h6">Shipment timeline</Typography><Typography variant="body2" color="text.secondary">Every recorded status change.</Typography></Box></Box>
              <CardContent sx={{ pt: 0 }}>
                {detail.timeline.length === 0 ? <EmptyState title="No timeline events" description="Shipment status changes will appear here." /> : (
                  <Box className="timeline">
                    {detail.timeline.map((event, index) => (
                      <Box className="timeline-item" key={`${event.changedAt}-${event.newStatus}-${index}`}>
                        <span className={`timeline-dot ${event.newStatus === detail.status ? 'current' : ''}`} />
                        <Box className="timeline-content"><Stack direction="row" sx={{ gap: 2, justifyContent: 'space-between', flexWrap: 'wrap' }}><Typography sx={{ fontWeight: 700 }}>{statusNames[event.newStatus]}</Typography><Typography variant="caption" color="text.secondary">{formatDateTime(event.changedAt)}</Typography></Stack>{event.remarks && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>{event.remarks}</Typography>}</Box>
                      </Box>
                    ))}
                  </Box>
                )}
              </CardContent>
            </Card>
            {assignmentHistory.length > 0 && <Card className="content-card" sx={{ mt: 2.5 }}>
              <Box className="card-heading"><Box><Typography variant="h6">Assignment history</Typography><Typography variant="body2" color="text.secondary">Recorded driver and vehicle changes.</Typography></Box></Box>
              <CardContent sx={{ pt: 0 }}>
                <Stack spacing={1.5}>
                  {assignmentHistory.map((item, index) => <Box className="assignment-history-row" key={`${item.changedAt}-${index}`}>
                    <span className="timeline-dot" />
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 650 }}>
                        Driver #{item.previousDriverId ?? '—'} → #{item.newDriverId ?? '—'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Vehicle #{item.previousVehicleId ?? '—'} → #{item.newVehicleId ?? '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{formatDateTime(item.changedAt)} · User #{item.actorUserId}</Typography>
                    </Box>
                  </Box>)}
                </Stack>
              </CardContent>
            </Card>}
          </Grid>
          <Grid size={{ xs: 12, lg: 4 }}>
            {detail.status === 'DELIVERED' && <Card className="content-card" sx={{ mb: 2.5 }}>
              <Box className="card-heading"><Box><Typography variant="h6">Proof of delivery</Typography><Typography variant="body2" color="text.secondary">Recipient and delivery record.</Typography></Box></Box>
              <CardContent sx={{ pt: 0 }}>
                {deliveryProof ? (
                  <Stack spacing={1.2}>
                    <DetailValue label="Recipient" value={deliveryProof.recipientName} />
                    <DetailValue label="Delivered at" value={formatDateTime(deliveryProof.deliveredAt)} />
                    <DetailValue label="Delivery document" value={`Document #${deliveryProof.deliveryDocumentId}`} />
                    {deliveryProof.signatureDocumentId && <DetailValue label="Signature document" value={`Document #${deliveryProof.signatureDocumentId}`} />}
                  </Stack>
                ) : (
                  <Stack spacing={1.5}>
                    <Typography variant="body2" color="text.secondary">No delivery proof has been recorded yet.</Typography>
                    {documents.some((item) => item.documentType === 'DELIVERY_PROOF') && <Button variant="outlined" onClick={() => {
                      const deliveryDocument = documents.find((item) => item.documentType === 'DELIVERY_PROOF')
                      const signatureDocument = documents.find((item) => item.documentType === 'SIGNATURE')
                      setDeliveryDocumentId(deliveryDocument?.id ?? 0)
                      setSignatureDocumentId(signatureDocument?.id ?? '')
                      setRecipientName(detail.customerName)
                      setProofOpen(true)
                    }}>Record proof</Button>}
                  </Stack>
                )}
              </CardContent>
            </Card>}
            <Card className="content-card document-card">
              <Box className="card-heading"><Box><Typography variant="h6">Documents</Typography><Typography variant="body2" color="text.secondary">{documents.length} attached</Typography></Box><Tooltip title="Upload document"><IconButton aria-label="Upload document" onClick={() => setUploadOpen(true)}><CloudUploadOutlinedIcon /></IconButton></Tooltip></Box>
              {documents.length === 0 ? <EmptyState title="No documents yet" description="Pickup or delivery proofs will be stored here." /> : <Stack divider={<Divider />} className="document-list">
                {documents.map((document) => <Box key={document.id} className="document-row"><Box className="document-type-icon">{document.originalFileName.split('.').pop()?.toUpperCase() ?? 'FILE'}</Box><Box className="document-info"><Typography variant="body2" sx={{ fontWeight: 650 }} noWrap>{document.originalFileName}</Typography><Typography variant="caption" color="text.secondary">{document.documentType.replaceAll('_', ' ')} · {formatDate(document.uploadedAt)}</Typography></Box><IconButton size="small" aria-label={`Download ${document.originalFileName}`} onClick={() => void downloadDocument(document)}><DownloadOutlinedIcon fontSize="small" /></IconButton>{user.role === 'COMPANY_ADMIN' && !(detail.status === 'DELIVERED' && ['PICKUP_PROOF', 'DELIVERY_PROOF', 'SIGNATURE'].includes(document.documentType)) && <IconButton size="small" color="error" aria-label={`Delete ${document.originalFileName}`} onClick={() => void deleteDocument(document)}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>}</Box>)}
              </Stack>}
            </Card>
          </Grid>
        </Grid>

        <Dialog open={contactOpen} onClose={() => !saving && setContactOpen(false)} fullWidth maxWidth="xs">
          <Box component="form" onSubmit={(event) => void updateCustomerContact(event)}>
            <DialogTitle>Update receiver phone</DialogTitle>
            <DialogContent>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Use an international E.164 number. A verified customer with this phone will be linked automatically.
              </Typography>
              <TextField
                autoFocus
                required
                fullWidth
                type="tel"
                label="Receiver phone (E.164)"
                placeholder="+919876543210"
                value={customerPhone}
                onChange={(event) => setCustomerPhone(event.target.value)}
                helperText="Include + and the country calling code."
                slotProps={{ htmlInput: { pattern: '\\+[1-9]\\d{7,14}' } }}
              />
              {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setContactOpen(false)}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving…' : 'Save phone'}</Button>
            </DialogActions>
          </Box>
        </Dialog>
        <Dialog open={invitationLogsOpen} onClose={() => setInvitationLogsOpen(false)} fullWidth maxWidth="sm">
          <DialogTitle>Receiver invitation history</DialogTitle>
          <DialogContent>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
            {invitationLogsLoading ? <LoadingState label="Loading invitation history…" />
              : invitationLogs.length === 0 ? <EmptyState title="No invitation events" description="Receiver invitation events will appear here." />
                : <Stack className="public-timeline" sx={{ mt: 1 }}>
                  {invitationLogs.map((event, index) => (
                    <Box className="timeline-item" key={event.id}>
                      <span className={`timeline-dot ${index === 0 ? 'current' : ''}`} />
                      <Box className="timeline-content">
                        <Typography sx={{ fontWeight: 650 }}>{event.eventType.replaceAll('_', ' ')}</Typography>
                        <Typography variant="body2" color="text.secondary">{formatDateTime(event.occurredAt)}</Typography>
                        {event.detail && <Typography variant="body2" sx={{ mt: 0.6 }}>{event.detail}</Typography>}
                        {event.invitationId !== null && <Typography variant="caption" color="text.secondary">Invitation #{event.invitationId}</Typography>}
                      </Box>
                    </Box>
                  ))}
                </Stack>}
          </DialogContent>
          <DialogActions><Button onClick={() => setInvitationLogsOpen(false)}>Close</Button></DialogActions>
        </Dialog>
        <Dialog open={assignmentOpen} onClose={() => !saving && setAssignmentOpen(false)} fullWidth maxWidth="xs">
          <Box component="form" onSubmit={saveAssignment}><DialogTitle>Assign shipment</DialogTitle><DialogContent>{error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}<Stack spacing={2} sx={{ pt: 1 }}>
            <TextField required select fullWidth label="Driver" value={assignment.driverId || ''} onChange={(event) => setAssignment((current) => ({ ...current, driverId: Number(event.target.value) }))}>
              {selectableDrivers.map((driver) => {
                const availabilityInfo = availability?.drivers.find((item) => item.id === driver.id)
                return <MenuItem key={driver.id} value={driver.id}>{driver.firstName} {driver.lastName} · {driver.driverCode}{availabilityInfo?.expiryAlert ? ` · ${availabilityInfo.expiryAlert}` : ''}</MenuItem>
              })}
            </TextField>
            <TextField required select fullWidth label="Vehicle" value={assignment.vehicleId || ''} onChange={(event) => setAssignment((current) => ({ ...current, vehicleId: Number(event.target.value) }))}>
              {selectableVehicles.map((vehicle) => {
                const availabilityInfo = availability?.vehicles.find((item) => item.id === vehicle.id)
                return <MenuItem key={vehicle.id} value={vehicle.id}>{vehicle.vehicleNumber} · {vehicle.vehicleType}{availabilityInfo?.expiryAlert ? ` · ${availabilityInfo.expiryAlert}` : ''}</MenuItem>
              })}
            </TextField>
            <TextField fullWidth multiline minRows={2} label="Assignment remarks" value={assignment.remarks} onChange={(event) => setAssignment((current) => ({ ...current, remarks: event.target.value }))} />
            {selectableDrivers.length === 0 || selectableVehicles.length === 0 ? <Alert severity="warning">An available driver and vehicle are required before assignment. Review availability and expiry alerts.</Alert> : null}
          </Stack></DialogContent><DialogActions><Button onClick={() => setAssignmentOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !assignment.driverId || !assignment.vehicleId}>{saving ? 'Assigning…' : 'Assign shipment'}</Button></DialogActions></Box>
        </Dialog>
        <Dialog open={statusOpen} onClose={() => !saving && setStatusOpen(false)} fullWidth maxWidth="xs">
          <Box component="form" onSubmit={saveStatus}><DialogTitle>{nextStatus === 'CANCELLED' ? 'Cancel shipment' : `Update status to ${statusNames[nextStatus]}`}</DialogTitle><DialogContent>{error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}<Stack spacing={2} sx={{ pt: 1 }}>
            <TextField required select fullWidth label="New status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value as ShipmentStatus)}>
              {statusChoices.map((status) => <MenuItem key={status} value={status}>{statusNames[status]}</MenuItem>)}
            </TextField>
            {nextStatus === 'DELIVERED' && <TextField required fullWidth label="Receiver delivery code" inputMode="numeric" autoComplete="one-time-code" slotProps={{ htmlInput: { maxLength: 6, pattern: '\\d{6}' } }} value={deliveryOtp} onChange={(event) => setDeliveryOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} helperText="Ask the receiver to provide the code shown in their customer portal." />}
            <TextField fullWidth multiline minRows={2} label="Remarks (optional)" value={remarks} onChange={(event) => setRemarks(event.target.value)} />
          </Stack></DialogContent><DialogActions><Button onClick={() => setStatusOpen(false)}>Cancel</Button><Button type="submit" variant="contained" color={nextStatus === 'CANCELLED' ? 'error' : 'primary'} disabled={saving}>{saving ? 'Updating…' : 'Update status'}</Button></DialogActions></Box>
        </Dialog>
        <Dialog open={uploadOpen} onClose={() => !saving && setUploadOpen(false)} fullWidth maxWidth="xs">
          <Box component="form" onSubmit={uploadProof}><DialogTitle>Upload shipment document</DialogTitle><DialogContent>{error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}<Stack spacing={2} sx={{ pt: 1 }}>
            <TextField required select fullWidth label="Document type" value={documentType} onChange={(event) => setDocumentType(event.target.value as DocumentType)}>
              {(isDriver ? ['PICKUP_PROOF', 'DELIVERY_PROOF', 'SIGNATURE'] as DocumentType[] : ['PICKUP_PROOF', 'DELIVERY_PROOF', 'SIGNATURE', 'INVOICE'] as DocumentType[]).map((type) => <MenuItem key={type} value={type}>{type.replaceAll('_', ' ')}</MenuItem>)}
            </TextField>
            <Button component="label" variant="outlined" startIcon={<CloudUploadOutlinedIcon />} className="file-picker">{file ? file.name : 'Choose JPG, PNG, or PDF'}
              <input hidden type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            </Button>
            <Typography variant="caption" color="text.secondary">Maximum file size: 10 MB.</Typography>
          </Stack></DialogContent><DialogActions><Button onClick={() => setUploadOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !file}>{saving ? 'Uploading…' : 'Upload file'}</Button></DialogActions></Box>
        </Dialog>
        <Dialog open={exceptionOpen} onClose={() => !saving && setExceptionOpen(false)} fullWidth maxWidth="sm">
          <Box component="form" onSubmit={(event) => void submitDeliveryException(event)}>
            <DialogTitle>Record delivery exception</DialogTitle>
            <DialogContent>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>This company-admin override marks the out-for-delivery shipment as delivered without the receiver code. A delivery proof document is still required.</Typography>
              <Stack spacing={2}>
                <TextField required fullWidth label="Reason" slotProps={{ htmlInput: { maxLength: 1000 } }} value={exceptionForm.reason} onChange={(event) => setExceptionForm((current) => ({ ...current, reason: event.target.value }))} />
                <TextField fullWidth multiline minRows={3} label="Additional remarks (optional)" slotProps={{ htmlInput: { maxLength: 2000 } }} value={exceptionForm.remarks} onChange={(event) => setExceptionForm((current) => ({ ...current, remarks: event.target.value }))} />
                {error && <Alert severity="error">{error}</Alert>}
              </Stack>
            </DialogContent>
            <DialogActions><Button onClick={() => setExceptionOpen(false)}>Cancel</Button><Button type="submit" variant="contained" color="warning" disabled={saving || !exceptionForm.reason.trim()}>{saving ? 'Recording…' : 'Record exception'}</Button></DialogActions>
          </Box>
        </Dialog>
        <Dialog open={proofOpen} onClose={() => !saving && setProofOpen(false)} fullWidth maxWidth="sm">
          <Box component="form" onSubmit={(event) => void saveDeliveryProof(event)}>
            <DialogTitle>Record proof of delivery</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ pt: 0.5 }}>
                <TextField required fullWidth label="Recipient name" slotProps={{ htmlInput: { maxLength: 255 } }} value={recipientName} onChange={(event) => setRecipientName(event.target.value)} />
                {documents.some((item) => item.documentType === 'DELIVERY_PROOF') ? (
                  <TextField required select fullWidth label="Delivery document" value={deliveryDocumentId || ''} onChange={(event) => setDeliveryDocumentId(Number(event.target.value))}>
                    {documents.filter((item) => item.documentType === 'DELIVERY_PROOF').map((item) => <MenuItem key={item.id} value={item.id}>{item.originalFileName}</MenuItem>)}
                  </TextField>
                ) : (
                  <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => {
                    setProofOpen(false)
                    setDocumentType('DELIVERY_PROOF')
                    setUploadOpen(true)
                  }}>Upload</Button>}>Upload a delivery proof document before recording the proof of delivery.</Alert>
                )}
                {documents.some((item) => item.documentType === 'SIGNATURE') && (
                  <TextField select fullWidth label="Signature document (optional)" value={signatureDocumentId} onChange={(event) => setSignatureDocumentId(event.target.value ? Number(event.target.value) : '')}>
                    <MenuItem value="">No signature document</MenuItem>
                    {documents.filter((item) => item.documentType === 'SIGNATURE').map((item) => <MenuItem key={item.id} value={item.id}>{item.originalFileName}</MenuItem>)}
                  </TextField>
                )}
                {error && <Alert severity="error">{error}</Alert>}
              </Stack>
            </DialogContent>
            <DialogActions><Button onClick={() => setProofOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !deliveryDocumentId || !recipientName.trim() || !documents.some((item) => item.documentType === 'DELIVERY_PROOF')}>{saving ? 'Recording…' : 'Record proof'}</Button></DialogActions>
          </Box>
        </Dialog>
      </Box>
    )
  }

  return (
    <Box>
      <PageHeader
        eyebrow={isDriver ? 'YOUR ROUTE' : 'SHIPMENT MANAGEMENT'}
        title={isDriver ? 'My assigned shipments' : 'Shipments'}
        description={isDriver ? 'Everything assigned to you, from pickup through delivery.' : 'Create, assign, and follow every shipment in your operation.'}
        action={canManage && <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => onNavigate('create-shipment')}>Create shipment</Button>}
      />
      {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {error && <Box sx={{ mb: 2.5 }}><ErrorState message={error} retry={() => { setLoading(true); setError(''); void loadList() }} /></Box>}
      <Card className="content-card">
        <Box className="list-toolbar">
          <TextField size="small" placeholder="Search this page…" value={search} onChange={(event) => setSearch(event.target.value)} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} sx={{ width: { xs: '100%', sm: 300 } }} />
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><Chip size="small" variant="outlined" label={`${filtered.length} shown on this page`} /><TextField select size="small" label="Rows" value={pageSize} onChange={(event) => { setLoading(true); setCurrentPage(0); setPageSize(Number(event.target.value)) }} sx={{ width: 105 }}><MenuItem value={10}>10 / page</MenuItem><MenuItem value={20}>20 / page</MenuItem><MenuItem value={50}>50 / page</MenuItem><MenuItem value={100}>100 / page</MenuItem></TextField></Stack>
        </Box>
        {loading ? <LoadingState label="Loading shipments…" /> : filtered.length === 0 ? (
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
                <TableCell><IconButton aria-label={`Open ${shipment.shipmentNumber}`} size="small" onClick={() => onNavigate(`shipment:${shipment.id}`)}><ArrowForwardRoundedIcon fontSize="small" /></IconButton></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table></Box>
        )}
        {!loading && totalPages > 1 && <Box className="shipment-pagination">
          <Typography variant="caption" color="text.secondary">Page {currentPage + 1} of {totalPages}</Typography>
          <Pagination
            count={totalPages}
            page={currentPage + 1}
            onChange={(_, value) => { setLoading(true); setCurrentPage(value - 1) }}
            color="primary"
            size="small"
            aria-label="Shipment pages"
          />
        </Box>}
      </Card>
    </Box>
  )
}

function DetailValue({ label, value }: { label: string; value: string }) {
  return <Grid size={{ xs: 12, sm: 6 }}><Typography className="eyebrow">{label}</Typography><Typography variant="body2" sx={{ mt: 0.45 }}>{value}</Typography></Grid>
}

function allowedStatusChoices(status: ShipmentStatus, role: AuthUser['role']): ShipmentStatus[] {
  const transitions: Record<ShipmentStatus, ShipmentStatus[]> = {
    CREATED: [],
    ASSIGNED: ['ACCEPTED'],
    ACCEPTED: ['PICKED_UP'],
    PICKED_UP: ['IN_TRANSIT'],
    IN_TRANSIT: ['OUT_FOR_DELIVERY'],
    OUT_FOR_DELIVERY: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
  }
  const valid = transitions[status]
  return role === 'DRIVER' || status === 'DELIVERED' || status === 'CANCELLED'
    ? valid
    : [...valid, 'CANCELLED']
}
