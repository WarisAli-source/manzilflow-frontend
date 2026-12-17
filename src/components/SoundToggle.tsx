import { useEffect, useState } from 'react'
import { IconButton, Tooltip } from '@mui/material'
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded'
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded'
import { isSoundMuted, playSound, setSoundMuted, subscribeSoundMuted, unlockAudio } from '../sound'

/** Persisted mute toggle for notification sounds (and vibration). */
export default function SoundToggle() {
  const [muted, setMuted] = useState(() => isSoundMuted())

  useEffect(() => subscribeSoundMuted(setMuted), [])

  async function toggle() {
    const next = !muted
    setSoundMuted(next)
    setMuted(next)
    if (!next) {
      // The click is a user gesture, so this also unlocks the AudioContext;
      // the short chime confirms sound is actually working.
      await unlockAudio()
      playSound('success')
    }
  }

  return (
    <Tooltip title={muted ? 'Unmute notification sounds' : 'Mute notification sounds'}>
      <IconButton
        aria-label={muted ? 'Unmute notification sounds' : 'Mute notification sounds'}
        aria-pressed={muted}
        onClick={() => void toggle()}
      >
        {muted ? <VolumeOffRoundedIcon /> : <VolumeUpRoundedIcon />}
      </IconButton>
    </Tooltip>
  )
}
