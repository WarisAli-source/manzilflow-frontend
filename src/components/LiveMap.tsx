import { useEffect, useRef } from 'react'
import { Alert, Box } from '@mui/material'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

export interface LiveMapPoint {
  id: string
  title: string
  subtitle?: string
  latitude: number
  longitude: number
  recordedAt?: string
  estimatedArrivalAt?: string | null
  delayed?: boolean
  stale?: boolean
}

export interface LiveMapRoute {
  id: string
  positions: [number, number][]
}

type Props = {
  points: LiveMapPoint[]
  routes?: LiveMapRoute[]
  selectedId?: string
  onSelect?: (id: string) => void
  height?: number
}

const defaultCenter: [number, number] = [20.5937, 78.9629]

function MapViewport({ points, routes, selectedId }: Pick<Props, 'points' | 'routes' | 'selectedId'>) {
  const map = useMap()
  const initialViewSet = useRef(false)
  const previousSelectedId = useRef(selectedId)
  const previousSelectedHasPoint = useRef(points.some((point) => point.id === selectedId))

  useEffect(() => {
    const selected = points.find((point) => point.id === selectedId)
    const selectionChanged = previousSelectedId.current !== selectedId
      || (!previousSelectedHasPoint.current && Boolean(selected))
    previousSelectedId.current = selectedId
    previousSelectedHasPoint.current = Boolean(selected)
    if (selected && selectionChanged) {
      map.flyTo([selected.latitude, selected.longitude], Math.max(map.getZoom(), 13))
      initialViewSet.current = true
      return
    }
    if (initialViewSet.current) return

    const positions = [
      ...points.map((point) => [point.latitude, point.longitude] as [number, number]),
      ...(routes ?? []).flatMap((route) => route.positions),
    ]
    if (positions.length === 0) return
    initialViewSet.current = true
    if (positions.length === 1) {
      map.setView(positions[0], 13)
      return
    }
    map.fitBounds(positions, { padding: [32, 32], maxZoom: 14 })
  }, [map, points, routes, selectedId])

  return null
}

export default function LiveMap({ points, routes = [], selectedId, onSelect, height = 380 }: Props) {
  return (
    <Box>
      {points.length === 0 && (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          Waiting for the driver’s first GPS update. Shipment addresses are not mapped automatically.
        </Alert>
      )}
      <Box sx={{ height, borderRadius: 2, overflow: 'hidden', border: 1, borderColor: 'divider' }}>
        <MapContainer
          center={defaultCenter}
          zoom={5}
          scrollWheelZoom
          style={{ width: '100%', height: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapViewport points={points} routes={routes} selectedId={selectedId} />
          {routes.map((route) => route.positions.length > 1 && (
            <Polyline key={route.id} positions={route.positions} pathOptions={{ color: '#5878ec', weight: 4, opacity: 0.7 }} />
          ))}
          {points.map((point) => (
            <CircleMarker
              key={point.id}
              center={[point.latitude, point.longitude]}
              radius={point.id === selectedId ? 10 : 8}
              pathOptions={{
                color: point.delayed ? '#d64045' : point.stale ? '#687386' : point.id === selectedId ? '#294fc9' : '#5878ec',
                fillColor: point.delayed ? '#ed737b' : point.stale ? '#a7afbd' : '#7894f4',
                fillOpacity: 0.9,
                weight: 2,
              }}
              eventHandlers={onSelect ? { click: () => onSelect(point.id) } : undefined}
            >
              <Popup>
                <strong>{point.title}</strong>
                {point.subtitle && <><br />{point.subtitle}</>}
                {point.recordedAt && <><br />Updated {new Date(point.recordedAt).toLocaleString()}</>}
                {point.estimatedArrivalAt && <><br />ETA {new Date(point.estimatedArrivalAt).toLocaleString()}</>}
                {point.delayed && <><br /><strong>Delayed</strong></>}
                {point.stale && <><br /><strong>GPS location is stale</strong></>}
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </Box>
      <Box sx={{ mt: 1, color: 'text.secondary', fontSize: 12 }}>
        Map tiles © OpenStreetMap contributors
      </Box>
    </Box>
  )
}
