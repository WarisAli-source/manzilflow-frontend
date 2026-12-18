import { useCallback, useEffect, useRef, useState } from 'react'

export type AsyncState<T> = { data: T | null; loading: boolean; error: string; reload: () => void; setData: (value: T | null) => void }

/**
 * Loads data once (and again on reload or when deps change). Keeps the previous data visible while
 * refreshing, ignores results from outdated calls, and never sets state synchronously in the effect.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const latest = useRef(0)
  const loaderRef = useRef(loader)
  useEffect(() => { loaderRef.current = loader })

  useEffect(() => {
    const id = ++latest.current
    const timer = window.setTimeout(() => {
      setLoading(true)
      loaderRef.current()
        .then((value) => { if (id === latest.current) { setData(value); setError('') } })
        .catch((e: unknown) => { if (id === latest.current) setError(e instanceof Error ? e.message : 'Something went wrong') })
        .finally(() => { if (id === latest.current) setLoading(false) })
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, loading, error, reload, setData }
}
