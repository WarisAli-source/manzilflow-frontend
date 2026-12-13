import { Box, Stack, Typography } from '@mui/material'
import type { Concern, ConcernTimelineEntry, ConcernStatus } from '../types'
import { formatDateTime } from '../utils'

type Props = {
  concern: Concern
  audience: 'customer' | 'company'
}

const statusLabels: Record<ConcernStatus, string> = {
  OPEN: 'open',
  IN_PROGRESS: 'in progress',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
}

function eventTitle(event: ConcernTimelineEntry): string {
  switch (event.eventType) {
    case 'CREATED': return 'Concern raised'
    case 'STATUS_CHANGED':
      return event.newStatus === 'IN_PROGRESS' ? 'Marked in progress'
        : event.newStatus === 'RESOLVED' ? 'Marked resolved'
          : event.newStatus === 'CLOSED' ? 'Closed'
            : 'Status changed'
    case 'RESPONSE_ADDED': return 'Company responded'
    case 'RESPONSE_UPDATED': return 'Company response updated'
    case 'ASSIGNED': return 'Assigned to the delivery team'
    case 'STATUS_SNAPSHOT': return 'Status history snapshot'
    case 'RESPONSE_SNAPSHOT': return 'Earlier company response'
  }
}

function eventDetail(event: ConcernTimelineEntry, description: string): string | null {
  if (event.eventType === 'CREATED') return description
  if (event.eventType === 'STATUS_CHANGED' && event.oldStatus && event.newStatus) {
    return `${statusLabels[event.oldStatus]} → ${statusLabels[event.newStatus]}`
  }
  if (event.eventType === 'ASSIGNED') return event.message ?? 'Concern assigned to a company representative.'
  return event.message
}

function actorLabel(actorType: ConcernTimelineEntry['actorType'], audience: Props['audience']): string {
  if (audience === 'customer') return actorType === 'CUSTOMER' ? 'You' : 'Company'
  return actorType === 'CUSTOMER' ? 'Customer' : 'Company team'
}

export default function ConcernTimeline({ concern, audience }: Props) {
  return (
    <Box>
      <Typography variant="h6">Concern history</Typography>
      {concern.timeline.length === 0
        ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>No concern history is available yet.</Typography>
        : <Stack className="public-timeline" sx={{ mt: 2 }}>
          {concern.timeline.map((event, index) => {
            const detail = eventDetail(event, concern.description)
            return (
              <Box className="timeline-item" key={event.id}>
                <span className={`timeline-dot ${index === concern.timeline.length - 1 ? 'current' : ''}`} />
                <Box className="timeline-content">
                  <Typography sx={{ fontWeight: 650 }}>{eventTitle(event)}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {formatDateTime(event.occurredAt)} · {actorLabel(event.actorType, audience)}
                  </Typography>
                  {detail && <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{detail}</Typography>}
                </Box>
              </Box>
            )
          })}
        </Stack>}
    </Box>
  )
}
