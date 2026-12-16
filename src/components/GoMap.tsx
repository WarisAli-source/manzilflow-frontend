import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { useEffect } from 'react'
import 'leaflet/dist/leaflet.css'

type Pin = { lat: number; lng: number } | null
type Props = {
  pickup?: Pin
  drop?: Pin
  driver?: Pin
  onMapClick?: (lat: number, lng: number) => void
  height?: number
}

const defaultCenter: [number, number] = [20.5937, 78.9629]

function Clicks({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (event) => onMapClick?.(event.latlng.lat, event.latlng.lng) })
  return null
}

function Fit({ pins }: { pins: [number, number][] }) {
  const map = useMap()
  const key = pins.map((pin) => pin.join(',')).join('|')
  useEffect(() => {
    if (pins.length === 1) map.setView(pins[0], Math.max(map.getZoom(), 14))
    else if (pins.length > 1) map.fitBounds(pins, { padding: [40, 40] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return null
}

export default function GoMap({ pickup, drop, driver, onMapClick, height = 340 }: Props) {
  const pins: [number, number][] = [pickup, drop, driver].filter(Boolean).map((p) => [p!.lat, p!.lng])
  return (
    <MapContainer center={pins[0] ?? defaultCenter} zoom={pins.length ? 14 : 5} style={{ height, width: '100%', borderRadius: 8 }}>
      <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Clicks onMapClick={onMapClick} />
      <Fit pins={pins} />
      {pickup && drop && <Polyline positions={[[pickup.lat, pickup.lng], [drop.lat, drop.lng]]} pathOptions={{ dashArray: '6 8' }} />}
      {pickup && <CircleMarker center={[pickup.lat, pickup.lng]} radius={10} pathOptions={{ color: '#1b8a3a', fillOpacity: 0.9 }}><Popup>Pickup</Popup></CircleMarker>}
      {drop && <CircleMarker center={[drop.lat, drop.lng]} radius={10} pathOptions={{ color: '#d32f2f', fillOpacity: 0.9 }}><Popup>Drop</Popup></CircleMarker>}
      {driver && <CircleMarker center={[driver.lat, driver.lng]} radius={9} pathOptions={{ color: '#1f4fd8', fillOpacity: 0.9 }}><Popup>Driver</Popup></CircleMarker>}
    </MapContainer>
  )
}
