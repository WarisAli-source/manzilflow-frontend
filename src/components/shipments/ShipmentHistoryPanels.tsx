import { Box, Card, CardContent, Stack, Typography } from '@mui/material'
import { EmptyState } from '../common'
import { formatDateTime } from '../../utils'
import type { Shipment, ShipmentAssignmentHistory, ShipmentStatus } from '../../types'

type TimelineProps = {
  events: Shipment['timeline']
  currentStatus: ShipmentStatus
  statusNames: Record<ShipmentStatus, string>
}

export function ShipmentTimelineCard({ events, currentStatus, statusNames }: TimelineProps) {
  return (
    <Card className="content-card" sx={{ mt: 2.5 }}>
      <Box className="card-heading"><Box><Typography variant="h6">Shipment timeline</Typography><Typography variant="body2" color="text.secondary">Every recorded status change.</Typography></Box></Box>
      <CardContent sx={{ pt: 0 }}>
        {events.length === 0 ? <EmptyState title="No timeline events" description="Shipment status changes will appear here." /> : (
          <Box className="timeline">
            {events.map((event, index) => (
              <Box className="timeline-item" key={`${event.changedAt}-${event.newStatus}-${index}`}>
                <span className={`timeline-dot ${event.newStatus === currentStatus ? 'current' : ''}`} />
                <Box className="timeline-content">
                  <Stack direction="row" sx={{ gap: 2, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 700 }}>{statusNames[event.newStatus]}</Typography>
                    <Typography variant="caption" color="text.secondary">{formatDateTime(event.changedAt)}</Typography>
                  </Stack>
                  {event.remarks && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>{event.remarks}</Typography>}
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </CardContent>
    </Card>
  )
}

export function AssignmentHistoryCard({ history }: { history: ShipmentAssignmentHistory[] }) {
  if (history.length === 0) return null
  return (
    <Card className="content-card" sx={{ mt: 2.5 }}>
      <Box className="card-heading"><Box><Typography variant="h6">Assignment history</Typography><Typography variant="body2" color="text.secondary">Recorded driver and vehicle changes.</Typography></Box></Box>
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={1.5}>
          {history.map((item, index) => (
            <Box className="assignment-history-row" key={`${item.changedAt}-${index}`}>
              <span className="timeline-dot" />
              <Box sx={{ flex: 1 }}>
                <Typography variant="body2" sx={{ fontWeight: 650 }}>Driver #{item.previousDriverId ?? '—'} → #{item.newDriverId ?? '—'}</Typography>
                <Typography variant="body2" color="text.secondary">Vehicle #{item.previousVehicleId ?? '—'} → #{item.newVehicleId ?? '—'}</Typography>
                <Typography variant="caption" color="text.secondary">{formatDateTime(item.changedAt)} · User #{item.actorUserId}</Typography>
              </Box>
            </Box>
          ))}
        </Stack>
      </CardContent>
    </Card>
  )
}
