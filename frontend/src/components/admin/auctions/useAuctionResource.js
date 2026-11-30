import { useEffect, useState } from 'react'

export default function useAuctionResource(load) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    const publish = (value) => {
      if (!controller.signal.aborted) setResult({ load, attempt, ...value })
    }
    load(controller.signal).then(
      (data) => publish({ data }),
      (error) => publish({ error }),
    )
    return () => controller.abort()
  }, [load, attempt])

  const current = result?.load === load && result.attempt === attempt ? result : null
  return { data: current?.data, error: current?.error, loading: !current, retry: () => setAttempt((value) => value + 1) }
}
