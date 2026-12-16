export type PlaceResult = { address: string; lat: number; lng: number }
type Hit = { display_name: string; lat: string; lon: string }

/** Free address search through OpenStreetMap Nominatim (one request per click, as its usage policy asks). */
export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(query)}`
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('Address search is unavailable right now.')
  const hits = (await response.json()) as Hit[]
  return hits.map((hit) => ({ address: hit.display_name, lat: Number(Number(hit.lat).toFixed(6)), lng: Number(Number(hit.lon).toFixed(6)) }))
}

export async function reversePlace(lat: number, lng: number): Promise<string | null> {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } })
    if (!response.ok) return null
    const data = (await response.json()) as { display_name?: string }
    return data.display_name ?? null
  } catch { return null }
}

