import { useEffect, useState, type MouseEvent } from 'react'
import {
  Alert, Badge, Box, Button, CircularProgress, Divider, IconButton, List, ListItemButton,
  Popover, Stack, Tooltip, Typography,
} from '@mui/material'
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded'
import { api, ApiError } from '../api'
import type { InAppNotification } from '../types'
import { formatDateTime } from '../utils'

type Props = {
  token: string
  onSelect?: (notification: InAppNotification) => void | Promise<void>
}

export default function NotificationCenter({ token, onSelect }: Props) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const [notifications, setNotifications] = useState<InAppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeNotificationId, setActiveNotificationId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    const refreshCount = async () => {
      try {
        const result = await api.unreadNotificationCount(token)
        if (active) setUnreadCount(result.unreadCount)
      } catch (caught) {
        if (active) setError(caught instanceof ApiError ? caught.message : 'Unable to refresh notifications.')
      }
    }

    void refreshCount()
    const intervalId = window.setInterval(() => void refreshCount(), 30_000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [token])

  async function openInbox(element: HTMLElement) {
    setAnchorEl(element)
    setLoading(true)
    setError('')
    setFeedback('')
    try {
      const [items, count] = await Promise.all([
        api.notifications(token),
        api.unreadNotificationCount(token),
      ])
      setNotifications(items)
      setUnreadCount(count.unreadCount)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load notifications.')
    } finally {
      setLoading(false)
    }
  }

  async function handleToggle(event: MouseEvent<HTMLElement>) {
    if (anchorEl) {
      setAnchorEl(null)
      return
    }
    await openInbox(event.currentTarget)
  }

  async function handleSelect(notification: InAppNotification) {
    setError('')
    setFeedback('')
    setActiveNotificationId(notification.id)
    try {
      const selected = notification.readAt
        ? notification
        : await api.markNotificationRead(notification.id, token)
      if (!notification.readAt) {
        setNotifications((current) => current.map((item) => item.id === selected.id ? selected : item))
        setUnreadCount((current) => Math.max(0, current - 1))
      }
      setAnchorEl(null)
      await onSelect?.(selected)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to open this notification.')
    } finally {
      setActiveNotificationId(null)
    }
  }

  async function handleMarkAllRead() {
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      const result = await api.markAllNotificationsRead(token)
      const readAt = new Date().toISOString()
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? readAt })))
      setUnreadCount(0)
      setFeedback(`${result.updatedCount} notification${result.updatedCount === 1 ? '' : 's'} marked as read.`)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to mark notifications as read.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Tooltip title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}>
        <IconButton
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          aria-haspopup="true"
          aria-expanded={Boolean(anchorEl)}
          onClick={(event) => void handleToggle(event)}
        >
          <Badge badgeContent={unreadCount > 99 ? '99+' : unreadCount} color="error" max={99}>
            <NotificationsNoneRoundedIcon />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 'min(420px, calc(100vw - 24px))', maxHeight: 'min(600px, calc(100vh - 90px))', overflow: 'hidden' } } }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2, py: 1.5, gap: 1 }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 750 }}>Notifications</Typography>
            <Typography variant="caption" color="text.secondary">
              {unreadCount} unread
            </Typography>
          </Box>
          <Button size="small" disabled={saving || unreadCount === 0} onClick={() => void handleMarkAllRead()}>
            {saving ? <CircularProgress size={16} /> : 'Mark all read'}
          </Button>
        </Box>
        <Divider />
        {error && <Alert severity="error" sx={{ m: 1.5 }}>{error}</Alert>}
        {feedback && <Alert severity="success" sx={{ m: 1.5 }}>{feedback}</Alert>}
        {loading ? (
          <Stack sx={{ minHeight: 140, alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress size={24} aria-label="Loading notifications" />
          </Stack>
        ) : notifications.length === 0 ? (
          <Typography color="text.secondary" variant="body2" sx={{ py: 5, textAlign: 'center' }}>
            You’re all caught up.
          </Typography>
        ) : (
          <List disablePadding sx={{ maxHeight: 'min(500px, calc(100vh - 190px))', overflowY: 'auto', py: 0.5 }}>
            {notifications.map((notification) => (
              <ListItemButton
                key={notification.id}
                onClick={() => void handleSelect(notification)}
                disabled={activeNotificationId === notification.id}
                sx={{
                  alignItems: 'flex-start',
                  gap: 1.25,
                  px: 2,
                  py: 1.4,
                  bgcolor: notification.readAt ? 'transparent' : 'action.hover',
                }}
              >
                <Box sx={{ width: 8, height: 8, mt: 0.8, flexShrink: 0, borderRadius: '50%', bgcolor: notification.readAt ? 'transparent' : 'primary.main' }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: notification.readAt ? 500 : 750 }}>{notification.title}</Typography>
                  <Stack spacing={0.6} sx={{ mt: 0.4 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{notification.message}</Typography>
                    <Typography variant="caption" color="text.secondary">{formatDateTime(notification.createdAt)}</Typography>
                  </Stack>
                </Box>
                {activeNotificationId === notification.id && <CircularProgress size={16} sx={{ mt: 0.5 }} />}
              </ListItemButton>
            ))}
          </List>
        )}
      </Popover>
    </>
  )
}
