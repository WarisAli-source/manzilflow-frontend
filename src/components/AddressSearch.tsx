import { useState } from 'react'
import { Alert, Button, List, ListItemButton, ListItemText, Stack, TextField } from '@mui/material'

import { searchPlaces, type PlaceResult } from '../places'

type Props = { label: string; value: string; onChange: (value: string) => void; onPick: (place: PlaceResult) => void }

export default function AddressSearch({ label, value, onChange, onPick }: Props) {
  const [results, setResults] = useState<PlaceResult[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function search() {
    if (value.trim().length < 3) return
    setBusy(true); setError('')
    try {
      const found = await searchPlaces(value.trim())
      setResults(found)
      if (found.length === 0) setError('No match. Try a landmark or area, or tap the map.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Search failed') } finally { setBusy(false) }
  }

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1}>
        <TextField fullWidth label={label} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search() } }} />
        <Button variant="outlined" disabled={busy} onClick={() => void search()}>Search</Button>
      </Stack>
      {error && <Alert severity="info">{error}</Alert>}
      {results.length > 0 && (
        <List dense sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}>
          {results.map((place) => (
            <ListItemButton key={`${place.lat},${place.lng}`} onClick={() => { onPick(place); setResults([]) }}>
              <ListItemText primary={place.address} />
            </ListItemButton>
          ))}
        </List>
      )}
    </Stack>
  )
}
