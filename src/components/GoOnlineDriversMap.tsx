import { Alert, Card, CardContent, Chip, Stack, Typography } from '@mui/material'
import LiveMap, { type LiveMapPoint } from './LiveMap'
import type { GoDriverOption } from '../go'

type Props = { drivers: GoDriverOption[] }

export default function GoOnlineDriversMap({ drivers }: Props) {
  const onlineDrivers = drivers.filter((driver) => driver.online)
  const withoutLocation = onlineDrivers.filter((driver) => driver.latitude == null || driver.longitude == null)
  const points: LiveMapPoint[] = drivers
    .filter((driver) => driver.online && driver.latitude != null && driver.longitude != null)
    .map((driver) => ({
      id: 'go-driver-' + driver.id,
      title: driver.name,
      subtitle: driver.company + ' · ' + (driver.busy ? 'On a delivery' : 'Available'),
      latitude: driver.latitude!,
      longitude: driver.longitude!,
      recordedAt: driver.locationAt ?? undefined,
    }))

  return (
    <Card><CardContent>
      <Stack direction="row" sx={{ mb: 1, justifyContent: "space-between", alignItems: "center" }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Live online drivers</Typography>
        <Chip size="small" label={onlineDrivers.length + ' online · ' + points.length + ' with GPS'} />
      </Stack>
      <LiveMap points={points} height={360} />
      {withoutLocation.length > 0 && <Alert severity="info" sx={{ mt: 1.5 }}>Online without a GPS fix: {withoutLocation.map((driver) => driver.name).join(', ')}. These drivers are online but cannot be pinned until they share their location.</Alert>}
    </CardContent></Card>
  )
}
