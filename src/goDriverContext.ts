import { createContext, useContext } from 'react'
import type { AvailableJob, GoOrder } from './go'

/**
 * Shared driver state owned by GoJobAlertsProvider (mounted in the staff shell
 * for drivers). The provider is the single poller for /go/driver/available and
 * /go/driver/jobs, so the alert popup can fire on any page and GoDriverPage
 * just renders this state instead of polling on its own.
 */
export interface GoDriverState {
  online: boolean
  /** True while an online/offline toggle request is in flight. */
  onlineBusy: boolean
  /** Last online-toggle / location problem worth showing on the Go page. */
  onlineError: string
  setOnline: (online: boolean) => Promise<void>
  available: AvailableJob[]
  jobs: GoOrder[]
  jobsLoaded: boolean
  /** Id of the request currently being accepted, if any. */
  acceptingId: number | null
  accept: (job: AvailableJob) => Promise<boolean>
  refresh: () => Promise<void>
  /**
   * Call before refreshing after the driver completes a job themselves, so the
   * job disappearing from /go/driver/jobs is not mistaken for a cancellation
   * or reassignment-away alert.
   */
  markExpectedRemoval: (jobId: number) => void
}

export const GoDriverContext = createContext<GoDriverState | null>(null)

export function useGoDriver(): GoDriverState | null {
  return useContext(GoDriverContext)
}
