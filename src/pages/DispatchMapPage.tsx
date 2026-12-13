import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Box, Card, CardContent, Chip, Grid, Stack, Typography } from '@mui/material'
import { api, ApiError } from '../api'
import type { AuthUser, DispatchMapResponse } from '../types'
import { LoadingState, PageHeader } from '../components/common'
import LiveMap, { type LiveMapPoint } from '../components/LiveMap'
import { formatDateTime, isLocationStale } from '../utils'

type Props = { user: AuthUser }
const emptyShipments: DispatchMapResponse['shipments'] = []

export default function DispatchMapPage({ user }: Props) {
  const [data, setData] = useState<DispatchMapResponse | null>(null)
  const [selectedId, setSelectedId] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const result = await api.dispatchMap(user.accessToken)
      setData(result)
      setError('')
      setSelectedId((current) => current && result.shipments.some((shipment) => String(shipment.shipmentId) === current)
        ? current : undefined)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load the dispatch map.')
    } finally {
      setLoading(false)
    }
  }, [user.accessToken])

  useEffect(() => {
    void Promise.resolve().then(refresh)
    const intervalId = window.setInterval(() => void refresh(), 15000)
    return () => window.clearInterval(intervalId)
  }, [refresh])

  const shipments = data?.shipments ?? emptyShipments
  const points = useMemo<LiveMapPoint[]>(() => shipments.flatMap((shipment) => {
    if (!shipment.latestLocation) return []
    return [{
      id: String(shipment.shipmentId),
      title: shipment.shipmentNumber,
      subtitle: `${shipment.status.replaceAll('_', ' ')}${shipment.assignedDriverName ? ` · ${shipment.assignedDriverName}` : ''}`,
      latitude: shipment.latestLocation.latitude,
      longitude: shipment.latestLocation.longitude,
      recordedAt: shipment.latestLocation.recordedAt,
      estimatedArrivalAt: shipment.latestLocation.estimatedArrivalAt,
      delayed: shipment.delayed,
      stale: isLocationStale(shipment.latestLocation.recordedAt),
    }]
  }), [shipments])

  if (loading && !data) return <LoadingState label="Loading the live dispatch map…" />

  return (
    <Box>
      <PageHeader
        eyebrow="LIVE OPERATIONS"
        title="Dispatch map"
        description="Active shipments and the latest GPS position shared by each driver. Refreshes every 15 seconds."
      />
      {error && <Alert severity={data ? 'warning' : 'error'} sx={{ mb: 2.5 }}>{error}</Alert>}
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card className="content-card">
            <CardContent>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5, gap: 1 }}>
                <Typography variant="h6">Driver locations</Typography>
                {data?.generatedAt && <Typography variant="caption" color="text.secondary">Updated {formatDateTime(data.generatedAt)}</Typography>}
              </Stack>
              <LiveMap points={points} selectedId={selectedId} onSelect={setSelectedId} height={520} />
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card className="content-card">
            <Box className="card-heading">
              <Box>
                <Typography variant="h6">Active shipments</Typography>
                <Typography variant="body2" color="text.secondary">
                  {shipments.length} in progress · {points.length} with a GPS update
                </Typography>
              </Box>
            </Box>
            {shipments.length === 0 ? (
              <Box sx={{ p: 2.5 }}><Typography color="text.secondary">No active shipments right now.</Typography></Box>
            ) : (
              <Stack spacing={1} sx={{ p: 1.5, pt: 0, maxHeight: 535, overflowY: 'auto' }}>
                {shipments.map((shipment) => (
                  <Card
                    key={shipment.shipmentId}
                    component="button"
                    type="button"
                    onClick={() => setSelectedId(String(shipment.shipmentId))}
                    sx={{
                      p: 1.5,
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: String(shipment.shipmentId) === selectedId ? 'primary.main' : 'divider',
                      '&:hover': { borderColor: 'primary.main' },
                    }}
                  >
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{shipment.shipmentNumber}</Typography>
                      {shipment.delayed && <Chip size="small" color="error" label="Delayed" />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      {shipment.status.replaceAll('_', ' ')} · {shipment.assignedDriverName ?? 'No driver assigned'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                      {shipment.latestLocation
                        ? `GPS updated ${formatDateTime(shipment.latestLocation.recordedAt)}${isLocationStale(shipment.latestLocation.recordedAt) ? ' · Stale' : ''}`
                        : 'Waiting for driver GPS'}
                    </Typography>
                  </Card>
                ))}
              </Stack>
            )}
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}
