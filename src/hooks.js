import { useCallback, useEffect, useState } from 'react'
import { call } from './api'

// Paged, searchable list backed by GET {path}?q=&field=&page=&size=&...extra
export function useList(path, defaultField, extra = {}) {
  const [field, setField] = useState(defaultField)
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [state, setState] = useState({ rows: [], total: 0, loading: true, error: '' })
  const [tick, setTick] = useState(0)
  const extraKey = JSON.stringify(extra)

  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1) }, 300); return () => clearTimeout(t) }, [q])

  useEffect(() => {
    let dead = false
    setState((s) => ({ ...s, loading: true, error: '' }))
    const params = new URLSearchParams({ field, q: dq, page, size, ...JSON.parse(extraKey) })
    call(`${path}?${params}`)
      .then((d) => !dead && setState({ rows: d.rows, total: d.total, loading: false, error: '' }))
      .catch((e) => !dead && setState((s) => ({ ...s, loading: false, error: e.message })))
    return () => { dead = true }
  }, [path, field, dq, page, size, extraKey, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, field, setField: (f) => { setField(f); setPage(1) }, q, setQ, page, setPage, size, setSize: (n) => { setSize(n); setPage(1) }, reload }
}

export function useLookups() {
  const [l, setL] = useState({ regions: [], incharges: [], donorTypes: [] })
  useEffect(() => { call('/api/lookups').then(setL).catch(() => {}) }, [])
  return l
}
