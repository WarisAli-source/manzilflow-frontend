import { useEffect, useState } from 'react'
import { Alert, Stack } from '@mui/material'
import { api } from '../api'

type Announcement = { id: number; message: string; severity: string }

export default function AnnouncementBanner({ token }: { token: string }) {
  const [items, setItems] = useState<Announcement[]>([])
  useEffect(() => { api.raw<Announcement[]>('GET', '/announcements/active', undefined, token).then(setItems).catch(() => setItems([])) }, [token])
  if (!Array.isArray(items) || items.length === 0) return null
  return <Stack spacing={1} sx={{ p: 1 }}>{items.map((item) => <Alert key={item.id} severity={item.severity === 'WARNING' ? 'warning' : 'info'}>{item.message}</Alert>)}</Stack>
}
