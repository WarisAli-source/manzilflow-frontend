import { Card, CardContent, Chip, Stack, Typography } from '@mui/material'
import LiveMap, { type LiveMapPoint } from './LiveMap'
import type { GoDriverOption } from '../go'

type Props = { drivers: GoDriverOption[] }

export default function GoOnlineDriversMap({ drivers }: Props) {
  const points: LiveMapPoint[] = drivers
    .filter((driver) => driver.online && driver.latitude != null && driver.longitude != null)
    .map((driver) => ({
      id: 'go-driver-' + driver.id,
      title: driver.name,
      subtitle: driver.company + ' · ' + (driver.busy ? 'On a delivery' : 'Available'),
      latitude: driver.latitude!,
      longitude: driver.longitude!,
      recordedAt: driver.locationAt ?? undefined,
      stale: !driver.locationAt || Date.now() - new Date(driver.locationAt).getTime() > 120000,
    }))

  return (
    <Card><CardContent>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Live online drivers</Typography>
        <Chip size="small" label={points.length + ' with GPS'} />
      </Stack>
      <LiveMap points={points} height={360} />
    </CardContent></Card>
  )
}
