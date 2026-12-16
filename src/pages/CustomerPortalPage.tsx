import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, Grid, IconButton, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography, Rating } from '@mui/material'
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded'
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded'
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded'
import LinkRoundedIcon from '@mui/icons-material/LinkRounded'
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined'
import VpnKeyOutlinedIcon from '@mui/icons-material/VpnKeyOutlined'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import AnnouncementBanner from '../components/AnnouncementBanner'
import { lazy, Suspense } from 'react'
import { t } from '../i18n'
import { api, ApiError } from '../api'
import type {
  Concern, ConcernCategory, CustomerAuthUser, CustomerReturn, CustomerReturnInput,
  CustomerReturnLocation, CustomerReturnReason, CustomerReturnStatus, CustomerShipment,
  CreateConcernInput, ConcernAttachment, InAppNotification,
} from '../types'
import { EmptyState, LoadingState, PageHeader } from '../components/common'
import { formatDate, formatDateTime } from '../utils'
import ConcernTimeline from '../components/ConcernTimeline'
import ConcernAttachments from '../components/ConcernAttachments'
import NotificationCenter from '../components/NotificationCenter'

const GoCustomerPage = lazy(() => import('./GoCustomerPage'))

type Props = {
  user: CustomerAuthUser
  invitationToken?: string
  onLogout: () => void
  colorMode: 'light' | 'dark'
  onToggleMode: () => void
}

const shipmentStatusLabels: Record<string, string> = {
  CREATED: 'Created',
  ASSIGNED: 'Driver assigned',
  ACCEPTED: 'Accepted',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

const concernCategories: ConcernCategory[] = ['DELIVERY_DELAY', 'DAMAGE', 'BILLING', 'OTHER']
const returnStatusLabels: Record<CustomerReturnStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ASSIGNED_FOR_PICKUP: 'Pickup assigned',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  ARRIVED_AT_DISPATCHER: 'At dispatcher',
  RECEIVED: 'Received',
}
const returnReasons: CustomerReturnReason[] = ['DAMAGED', 'DEFECTIVE', 'OTHER']

function RateDelivery({ id, token }: { id: number; token: string }) {
  const [driverStars, setDriver] = useState<number | null>(5)
  const [deliveryStars, setDelivery] = useState<number | null>(5)
  const [comment, setComment] = useState('')
  const [message, setMessage] = useState('')
  return <Box sx={{ mt: 2 }}>
    <Typography variant="h6">{t('Rate your delivery')}</Typography>
    <Stack direction="row" spacing={3} sx={{ my: 1 }}>
      <Box><Typography variant="caption">Driver</Typography><br /><Rating value={driverStars} onChange={(_, v) => setDriver(v)} /></Box>
      <Box><Typography variant="caption">Delivery</Typography><br /><Rating value={deliveryStars} onChange={(_, v) => setDelivery(v)} /></Box>
    </Stack>
    <TextField fullWidth size="small" label="Comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} sx={{ mb: 1 }} />
    <Button variant="outlined" disabled={!driverStars || !deliveryStars} onClick={() => api.raw('POST', `/customer/shipments/${id}/rating`, { driverStars, deliveryStars, comment }, token).then(() => setMessage('Thank you for rating!')).catch((e: unknown) => setMessage(e instanceof ApiError ? e.message : 'Could not save.'))}>Submit rating</Button>
    {message && <Alert severity="info" sx={{ mt: 1 }}>{message}</Alert>}
  </Box>
}

export default function CustomerPortalPage({ user, invitationToken, onLogout, colorMode, onToggleMode }: Props) {
  const [showGo, setShowGo] = useState(false)
  const [shipments, setShipments] = useState<CustomerShipment[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [shipment, setShipment] = useState<CustomerShipment | null>(null)
  const [concerns, setConcerns] = useState<Concern[]>([])
  const [customerReturns, setCustomerReturns] = useState<CustomerReturn[]>([])
  const [selectedReturn, setSelectedReturn] = useState<CustomerReturn | null>(null)
  const [returnLocations, setReturnLocations] = useState<CustomerReturnLocation[]>([])
  const [selectedConcern, setSelectedConcern] = useState<Concern | null>(null)
  const [tab, setTab] = useState<'shipments' | 'concerns' | 'returns'>('shipments')
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkToken, setLinkToken] = useState('')
  const [concernOpen, setConcernOpen] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnForm, setReturnForm] = useState<CustomerReturnInput>({ reason: 'OTHER', description: '' })
  const [concernForm, setConcernForm] = useState<CreateConcernInput>({
    category: 'OTHER',
    description: '',
  })
  const processedInvitation = useRef('')

  const loadPortal = useCallback(async () => {
    try {
      const [shipmentList, concernList, returnList] = await Promise.all([
        api.customerShipments(user.accessToken),
        api.customerConcerns(user.accessToken),
        api.customerReturns(user.accessToken),
      ])
      setShipments(shipmentList)
      setConcerns(concernList)
      setCustomerReturns(returnList)
      setSelectedId((current) => current && shipmentList.some((item) => item.id === current)
        ? current : shipmentList[0]?.id ?? null)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load your customer portal.')
    } finally {
      setLoading(false)
    }
  }, [user.accessToken])

  const loadShipment = useCallback(async (id: number) => {
    setDetailLoading(true)
    try {
      const detail = await api.customerShipment(id, user.accessToken)
      setShipment(detail)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load shipment details.')
    } finally {
      setDetailLoading(false)
    }
  }, [user.accessToken])

  const refreshPortal = useCallback(async () => {
    setError('')
    await loadPortal()
    if (selectedId !== null) await loadShipment(selectedId)
  }, [loadPortal, loadShipment, selectedId])

  useEffect(() => {
    void Promise.resolve().then(loadPortal)
  }, [loadPortal])

  useEffect(() => {
    const hasActiveShipment = shipments.some((item) => item.status !== 'DELIVERED' && item.status !== 'CANCELLED')
    if (!hasActiveShipment) return
    const refresh = () => { void refreshPortal() }
    const intervalId = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', refresh)
    }
  }, [refreshPortal, shipments])

  useEffect(() => {
    if (selectedId !== null) void Promise.resolve().then(() => loadShipment(selectedId))
    else void Promise.resolve().then(() => setShipment(null))
  }, [loadShipment, selectedId])

  const linkShipment = useCallback(async (token: string) => {
    const normalized = token.trim()
    if (!normalized) {
      setError('Enter the one-time shipment invitation code.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.linkCustomerShipment(normalized, user.accessToken)
      setLinkOpen(false)
      setLinkToken('')
      setNotice('Shipment linked to your account.')
      if (window.location.search) {
        window.history.replaceState({}, '', '/customer')
      }
      await loadPortal()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to link this shipment.')
    } finally {
      setSaving(false)
    }
  }, [loadPortal, user.accessToken])

  useEffect(() => {
    if (!invitationToken || processedInvitation.current === invitationToken) return
    processedInvitation.current = invitationToken
    void Promise.resolve().then(() => linkShipment(invitationToken))
  }, [invitationToken, linkShipment])

  async function resendDeliveryCode() {
    if (!shipment) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.resendCustomerDeliveryOtp(shipment.id, user.accessToken)
      await loadShipment(shipment.id)
      setNotice('A new delivery code has been requested. The current code is shown below when available.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to request a new delivery code.')
    } finally {
      setSaving(false)
    }
  }

  async function createConcern(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!shipment) return
    setSaving(true)
    setError('')
    try {
      const created = await api.createCustomerConcern(shipment.id, concernForm, user.accessToken)
      setConcerns((current) => [created, ...current])
      setConcernOpen(false)
      setConcernForm({ category: 'OTHER', description: '' })
      setNotice(`Concern submitted for ${shipment.shipmentNumber}.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to submit your concern.')
    } finally {
      setSaving(false)
    }
  }

  async function createReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!shipment || shipment.status !== 'DELIVERED') return
    setSaving(true)
    setError('')
    try {
      const created = await api.requestCustomerReturn(shipment.id, {
        reason: returnForm.reason,
        description: returnForm.description.trim(),
      }, user.accessToken)
      setCustomerReturns((current) => [created, ...current.filter((item) => item.id !== created.id)])
      setReturnOpen(false)
      setReturnForm({ reason: 'OTHER', description: '' })
      setTab('returns')
      setNotice(`Return requested for ${shipment.shipmentNumber}.`)
      await openCustomerReturn(created.id)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to request a return.')
    } finally {
      setSaving(false)
    }
  }

  async function openCustomerReturn(id: number) {
    setError('')
    try {
      const [detail, locations] = await Promise.all([
        api.customerReturn(id, user.accessToken),
        api.customerReturnLocations(id, user.accessToken),
      ])
      setSelectedReturn(detail)
      setReturnLocations(locations)
      setCustomerReturns((current) => current.map((item) => item.id === detail.id ? detail : item))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load return details.')
    }
  }

  function attachmentAdded(concernId: number, attachment: ConcernAttachment) {
    const add = (item: Concern) => item.id === concernId ? { ...item, attachments: [...item.attachments, attachment] } : item
    setConcerns((current) => current.map(add))
    setSelectedConcern((current) => current && add(current))
  }

  async function openConcern(id: number) {
    setError('')
    try {
      setSelectedConcern(await api.customerConcern(id, user.accessToken))
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load concern details.')
    }
  }

  function handleNotificationSelect(notification: InAppNotification) {
    if (notification.relatedId === null) return
    if (notification.relatedType === 'SHIPMENT') {
      setTab('shipments')
      setSelectedId(notification.relatedId)
    } else if (notification.relatedType === 'CONCERN') {
      setTab('concerns')
      void openConcern(notification.relatedId)
    } else if (notification.relatedType === 'CUSTOMER_RETURN') {
      setTab('returns')
      void openCustomerReturn(notification.relatedId)
    }
  }

  const shipmentReturn = shipment
    ? customerReturns.find((item) => item.shipmentId === shipment.id)
    : undefined

  async function handleLinkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await linkShipment(linkToken)
  }

  if (loading) return <Box className="customer-portal"><LoadingState label="Loading your shipments…" /></Box>

  if (showGo) {
    return <Suspense fallback={<LoadingState label="Opening ManzilFlow Go…" />}><GoCustomerPage token={user.accessToken} onBack={() => setShowGo(false)} /></Suspense>
  }

  return (
    <Box className="customer-portal">
      <AnnouncementBanner token={user.accessToken} />
      <Box className="customer-topbar">
        <a href="/customer" className="brand-lockup app-brand">
          <span className="brand-mark"><LocalShippingRoundedIcon /></span>
          <span>manzil<span className="brand-accent">flow</span></span>
        </a>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Button size="small" variant="contained" onClick={() => { const goUrl = import.meta.env.VITE_GO_APP_URL as string | undefined; if (goUrl) window.open(goUrl, '_blank', 'noopener'); else setShowGo(true) }}>Book a delivery (Go)</Button>
          <Typography variant="body2" color="text.secondary">{user.phoneNumber}</Typography>
          <NotificationCenter token={user.accessToken} onSelect={handleNotificationSelect} />
          <Tooltip title="Refresh shipment status and delivery code">
            <IconButton aria-label="Refresh shipments" onClick={() => void refreshPortal()}><RefreshRoundedIcon /></IconButton>
          </Tooltip>
          <Tooltip title={`Switch to ${colorMode === 'light' ? 'dark' : 'light'} mode`}>
            <IconButton aria-label={`Switch to ${colorMode === 'light' ? 'dark' : 'light'} mode`} onClick={onToggleMode}>
              {colorMode === 'light' ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Sign out">
            <IconButton aria-label="Sign out" onClick={onLogout}><LogoutRoundedIcon /></IconButton>
          </Tooltip>
        </Stack>
      </Box>
      <Box className="customer-content">
        <PageHeader
          eyebrow="CUSTOMER PORTAL"
          title="Your deliveries"
          description="Track linked shipments, receive delivery codes, and contact the delivery team."
          action={<Button variant="outlined" startIcon={<LinkRoundedIcon />} onClick={() => { setError(''); setLinkOpen(true) }}>Link a shipment</Button>}
        />
        {notice && <Alert severity="success" sx={{ mb: 2.5 }} onClose={() => setNotice('')}>{notice}</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2.5 }} onClose={() => setError('')}>{error}</Alert>}
        <Tabs value={tab} onChange={(_, value: 'shipments' | 'concerns' | 'returns') => setTab(value)} aria-label="Customer portal sections" sx={{ mb: 2.5 }}>
          <Tab value="shipments" label={`Shipments (${shipments.length})`} />
          <Tab value="concerns" label={`My concerns (${concerns.length})`} />
          <Tab value="returns" label={`Returns (${customerReturns.length})`} />
        </Tabs>

        {tab === 'shipments' ? (
          shipments.length === 0 ? (
            <Card className="content-card">
              <EmptyState
                title="No linked shipments yet"
                description="Use the one-time code sent to the receiver phone number to connect a shipment to your account."
                action={<Button variant="contained" startIcon={<LinkRoundedIcon />} onClick={() => setLinkOpen(true)}>Link a shipment</Button>}
              />
            </Card>
          ) : (
            <Grid container spacing={2.5}>
              <Grid size={{ xs: 12, md: 4 }}>
                <Stack spacing={1.5}>
                  {shipments.map((item) => (
                    <Card
                      className={`customer-shipment-card ${item.id === selectedId ? 'selected' : ''}`}
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      component="button"
                      type="button"
                      aria-pressed={item.id === selectedId}
                    >
                      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                        <Box sx={{ textAlign: 'left', minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 750 }}>{item.shipmentNumber}</Typography>
                          <Typography variant="caption" color="text.secondary">Est. {formatDate(item.estimatedDeliveryDate)}</Typography>
                        </Box>
                        <Chip size="small" label={shipmentStatusLabels[item.status] ?? item.status.replaceAll('_', ' ')} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.3, textAlign: 'left' }} noWrap>
                        To {item.deliveryAddress}
                      </Typography>
                    </Card>
                  ))}
                </Stack>
              </Grid>
              <Grid size={{ xs: 12, md: 8 }}>
                {detailLoading ? <LoadingState label="Loading shipment details…" /> : shipment ? (
                  <Card className="content-card">
                    <CardContent>
                      <Box className="customer-shipment-header">
                        <Box>
                          <Typography className="eyebrow">SHIPMENT NUMBER</Typography>
                          <Typography variant="h5" sx={{ fontWeight: 750 }}>{shipment.shipmentNumber}</Typography>
                        </Box>
                        <Chip color={shipment.status === 'DELIVERED' ? 'success' : shipment.status === 'CANCELLED' ? 'error' : 'primary'} label={shipmentStatusLabels[shipment.status] ?? shipment.status.replaceAll('_', ' ')} />
                      </Box>
                      {shipment.status === 'OUT_FOR_DELIVERY' && !shipment.deliveryConfirmed && (
                        <Box className="delivery-code-card">
                          <Box className="delivery-code-heading">
                            <span className="delivery-code-icon"><VpnKeyOutlinedIcon /></span>
                            <Box>
                              <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>Your delivery confirmation code</Typography>
                              <Typography variant="body2" color="text.secondary">Give this code to your driver when you receive the shipment.</Typography>
                            </Box>
                          </Box>
                          {shipment.deliveryOtp ? (
                            <Typography className="delivery-code" aria-label="Delivery confirmation code">{shipment.deliveryOtp}</Typography>
                          ) : (
                            <Typography color="text.secondary" sx={{ py: 1.5 }}>The code is not available yet. Request a new code or refresh shortly.</Typography>
                          )}
                          {shipment.deliveryOtpExpiresAt && <Typography variant="caption" color="text.secondary">Expires {formatDateTime(shipment.deliveryOtpExpiresAt)}</Typography>}
                          <Button size="small" disabled={saving} onClick={() => void resendDeliveryCode()} sx={{ mt: 1.3, alignSelf: 'flex-start' }}>
                            {saving ? 'Requesting…' : 'Request a new code'}
                          </Button>
                        </Box>
                      )}
                      {shipment.deliveryConfirmed && <Alert severity="success" sx={{ mt: 2 }}>Delivery has been confirmed.</Alert>}
                      {shipment.status === 'DELIVERED' && (
                        <Alert
                          severity={shipmentReturn?.status === 'REJECTED' ? 'warning' : 'info'}
                          sx={{ mt: 2, alignItems: 'center' }}
                          action={shipmentReturn
                            ? <Button color="inherit" size="small" onClick={() => { setTab('returns'); void openCustomerReturn(shipmentReturn.id) }}>View return</Button>
                            : <Button color="inherit" size="small" onClick={() => { setError(''); setReturnOpen(true) }}>Request a return</Button>}
                        >
                          {shipmentReturn
                            ? `Return ${returnStatusLabels[shipmentReturn.status].toLowerCase()} · ${shipmentReturn.reason.toLowerCase()}`
                            : 'Report a damaged or defective delivery by requesting a return.'}
                        </Alert>
                      )}
                      <Divider sx={{ my: 2.5 }} />
                      <Grid container spacing={2.2}>
                        <Grid size={{ xs: 12, sm: 6 }}><Typography className="eyebrow">PICKUP</Typography><Typography sx={{ mt: 0.5 }}>{shipment.pickupAddress}</Typography></Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><Typography className="eyebrow">DELIVERY</Typography><Typography sx={{ mt: 0.5 }}>{shipment.deliveryAddress}</Typography></Grid>
                        <Grid size={{ xs: 12, sm: 6 }}><Typography className="eyebrow">ESTIMATED DELIVERY</Typography><Typography sx={{ mt: 0.5 }}>{formatDate(shipment.estimatedDeliveryDate)}</Typography></Grid>
                      </Grid>
                      <Divider sx={{ my: 2.5 }} />
                      {shipment.status === 'DELIVERED' && <RateDelivery id={shipment.id} token={user.accessToken} />}
                      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 1.5 }}>
                        <Box><Typography variant="h6">Shipment timeline</Typography><Typography variant="body2" color="text.secondary">Status updates recorded for this shipment.</Typography></Box>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                          <Button variant="outlined" startIcon={<ReportProblemOutlinedIcon />} onClick={() => { setError(''); setConcernOpen(true) }}>Raise a concern</Button>
                        </Stack>
                      </Stack>
                      {shipment.timeline.length === 0 ? <Typography color="text.secondary" sx={{ mt: 2 }}>Shipment updates will appear here.</Typography> : (
                        <Stack className="public-timeline" sx={{ mt: 2 }}>
                          {shipment.timeline.map((item, index) => (
                            <Box className="timeline-item" key={`${item.occurredAt}-${item.status}-${index}`}>
                              <span className={`timeline-dot ${index === 0 ? 'current' : ''}`} />
                              <Box className="timeline-content">
                                <Typography sx={{ fontWeight: 650 }}>{shipmentStatusLabels[item.status] ?? item.status.replaceAll('_', ' ')}</Typography>
                                <Typography variant="body2" color="text.secondary">{formatDateTime(item.occurredAt)}</Typography>
                              </Box>
                            </Box>
                          ))}
                        </Stack>
                      )}
                    </CardContent>
                  </Card>
                ) : <EmptyState title="Choose a shipment" description="Select a shipment to view its latest tracking details." />}
              </Grid>
            </Grid>
          )
        ) : tab === 'concerns' ? concerns.length === 0 ? (
          <Card className="content-card"><EmptyState title="No concerns submitted" description="If you need help with a delivery, open its details and raise a concern." /></Card>
        ) : (
          <Grid container spacing={2}>
            {concerns.map((concern) => (
              <Grid key={concern.id} size={{ xs: 12, md: 6 }}>
                <Card className="content-card concern-card" onClick={() => void openConcern(concern.id)} component="button" type="button">
                  <CardContent>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                      <Box><Typography variant="body2" sx={{ fontWeight: 750 }}>{concern.shipmentNumber}</Typography><Typography variant="caption" color="text.secondary">{concern.category.replaceAll('_', ' ')} · {formatDate(concern.createdAt)}</Typography></Box>
                      <ConcernChip status={concern.status} />
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 1.5 }} className="concern-description">{concern.description}</Typography>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} sx={{ mt: 1.2, px: 0 }}>View response</Button>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        ) : customerReturns.length === 0 ? (
          <Card className="content-card"><EmptyState title="No returns requested" description="If a delivered shipment is damaged or defective, open its details to request a return." /></Card>
        ) : (
          <Grid container spacing={2}>
            {customerReturns.map((customerReturn) => (
              <Grid key={customerReturn.id} size={{ xs: 12, md: 6 }}>
                <Card className="content-card concern-card" onClick={() => void openCustomerReturn(customerReturn.id)} component="button" type="button">
                  <CardContent>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 750 }}>{customerReturn.shipmentNumber}</Typography>
                        <Typography variant="caption" color="text.secondary">{customerReturn.reason} · Requested {formatDate(customerReturn.createdAt)}</Typography>
                      </Box>
                      <ReturnChip status={customerReturn.status} />
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 1.5 }} className="concern-description">{customerReturn.description}</Typography>
                    <Button size="small" endIcon={<ArrowForwardRoundedIcon />} sx={{ mt: 1.2, px: 0 }}>View return history</Button>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>

      <Dialog open={linkOpen} onClose={() => !saving && setLinkOpen(false)} fullWidth maxWidth="xs">
        <Box component="form" onSubmit={(event) => void handleLinkSubmit(event)}>
          <DialogTitle>Link a shipment</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Enter the one-time invitation code sent to the phone number on the shipment.</Typography>
            <TextField autoFocus required fullWidth label="Invitation code" value={linkToken} onChange={(event) => setLinkToken(event.target.value)} />
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          </DialogContent>
          <DialogActions><Button onClick={() => setLinkOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving}>{saving ? 'Linking…' : 'Link shipment'}</Button></DialogActions>
        </Box>
      </Dialog>

      <Dialog open={concernOpen} onClose={() => !saving && setConcernOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={(event) => void createConcern(event)}>
          <DialogTitle>Raise a concern</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>For shipment {shipment?.shipmentNumber}. The company team will respond here.</Typography>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <TextField required select fullWidth label="Concern type" value={concernForm.category} onChange={(event) => setConcernForm((current) => ({ ...current, category: event.target.value as ConcernCategory }))}>
                {concernCategories.map((category) => <MenuItem key={category} value={category}>{category.replaceAll('_', ' ')}</MenuItem>)}
              </TextField>
              <TextField required fullWidth multiline minRows={4} label="Describe the issue" slotProps={{ htmlInput: { maxLength: 4000 } }} value={concernForm.description} onChange={(event) => setConcernForm((current) => ({ ...current, description: event.target.value }))} />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setConcernOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !concernForm.description.trim()}>{saving ? 'Submitting…' : 'Submit concern'}</Button></DialogActions>
        </Box>
      </Dialog>

      <Dialog open={returnOpen} onClose={() => !saving && setReturnOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={(event) => void createReturn(event)}>
          <DialogTitle>Request a shipment return</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              For delivered shipment {shipment?.shipmentNumber}. The company will review your request and pickup details.
            </Typography>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <TextField required select fullWidth label="Reason" value={returnForm.reason} onChange={(event) => setReturnForm((current) => ({ ...current, reason: event.target.value as CustomerReturnReason }))}>
                {returnReasons.map((reason) => <MenuItem key={reason} value={reason}>{reason === 'OTHER' ? 'Other issue' : reason.toLowerCase()}</MenuItem>)}
              </TextField>
              <TextField required fullWidth multiline minRows={4} label="Describe the issue" slotProps={{ htmlInput: { maxLength: 2000 } }} value={returnForm.description} onChange={(event) => setReturnForm((current) => ({ ...current, description: event.target.value }))} />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setReturnOpen(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !returnForm.description.trim()}>{saving ? 'Submitting…' : 'Request return'}</Button></DialogActions>
        </Box>
      </Dialog>

      <Dialog open={Boolean(selectedReturn)} onClose={() => setSelectedReturn(null)} fullWidth maxWidth="sm">
        {selectedReturn && <>
          <DialogTitle>Return · {selectedReturn.shipmentNumber}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
                <Typography color="text.secondary">{selectedReturn.reason.toLowerCase()}</Typography>
                <ReturnChip status={selectedReturn.status} />
              </Stack>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{selectedReturn.description}</Typography>
              {selectedReturn.companyNote && <Alert severity="info"><strong>Company update:</strong> {selectedReturn.companyNote}</Alert>}
              <Box>
                <Typography variant="h6">Return history</Typography>
                {selectedReturn.timeline.length === 0
                  ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No status history is available yet.</Typography>
                  : <Stack className="public-timeline" sx={{ mt: 1.5 }}>
                    {selectedReturn.timeline.map((event, index) => (
                      <Box className="timeline-item" key={`${event.changedAt}-${event.newStatus}-${index}`}>
                        <span className={`timeline-dot ${index === selectedReturn.timeline.length - 1 ? 'current' : ''}`} />
                        <Box className="timeline-content">
                          <Typography sx={{ fontWeight: 650 }}>
                            {event.oldStatus ? `${returnStatusLabels[event.oldStatus]} → ` : ''}{returnStatusLabels[event.newStatus]}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">{formatDateTime(event.changedAt)} · {event.actorName}</Typography>
                          {event.remarks && <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{event.remarks}</Typography>}
                        </Box>
                      </Box>
                    ))}
                  </Stack>}
              </Box>
              <Box>
                <Typography variant="h6">Pickup location updates</Typography>
                {returnLocations.length === 0
                  ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No pickup location updates yet.</Typography>
                  : <Stack spacing={1} sx={{ mt: 1 }}>
                    {returnLocations.map((location, index) => (
                      <Box key={`${location.recordedAt}-${index}`} className="assignment-history-row">
                        <span className="timeline-dot" />
                        <Box>
                          <Typography variant="body2">{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatDateTime(location.recordedAt)}{location.estimatedArrivalAt ? ` · ETA ${formatDateTime(location.estimatedArrivalAt)}` : ''}
                          </Typography>
                        </Box>
                      </Box>
                    ))}
                  </Stack>}
              </Box>
              <Box>
                <Typography className="eyebrow">PICKUP ADDRESS</Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>{selectedReturn.returnPickupAddress}</Typography>
                <Typography className="eyebrow" sx={{ mt: 1.5 }}>RETURN DESTINATION</Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>{selectedReturn.returnDestinationAddress ?? 'Not assigned yet'}</Typography>
              </Box>
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setSelectedReturn(null)}>Close</Button></DialogActions>
        </>}
      </Dialog>

      <Dialog open={Boolean(selectedConcern)} onClose={() => setSelectedConcern(null)} fullWidth maxWidth="sm">
        {selectedConcern && <>
          <DialogTitle>Concern · {selectedConcern.shipmentNumber}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 0.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}><Typography color="text.secondary">{selectedConcern.category.replaceAll('_', ' ')}</Typography><ConcernChip status={selectedConcern.status} /></Stack>
              <ConcernTimeline concern={selectedConcern} audience="customer" />
              <ConcernAttachments key={selectedConcern.id} concern={selectedConcern} audience="customer" token={user.accessToken} onAdded={(attachment) => attachmentAdded(selectedConcern.id, attachment)} />
              {!selectedConcern.companyResponse && <Typography variant="body2" color="text.secondary">The company has not responded yet.</Typography>}
            </Stack>
          </DialogContent>
          <DialogActions><Button onClick={() => setSelectedConcern(null)}>Close</Button></DialogActions>
        </>}
      </Dialog>
      <Box className="customer-footer"><Typography variant="caption">© {new Date().getFullYear()} Manzilflow</Typography></Box>
    </Box>
  )
}

function ConcernChip({ status }: { status: Concern['status'] }) {
  const color = status === 'RESOLVED' || status === 'CLOSED' ? 'success' : status === 'IN_PROGRESS' ? 'info' : 'warning'
  return <Chip size="small" color={color} label={status.replaceAll('_', ' ')} />
}

function ReturnChip({ status }: { status: CustomerReturnStatus }) {
  const color = status === 'RECEIVED' ? 'success'
    : status === 'REJECTED' ? 'error'
      : status === 'IN_TRANSIT' || status === 'APPROVED' || status === 'ASSIGNED_FOR_PICKUP' ? 'info'
        : 'warning'
  return <Chip size="small" color={color} label={returnStatusLabels[status]} />
}
