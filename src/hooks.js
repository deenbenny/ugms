import { useCallback, useEffect, useState } from 'react'
import { call } from './api'

// Paged, searchable list backed by GET {path}?q=&field=&page=&size=&...extra
export function useList(path, defaultField, extra = {}) {
  const [field, setField] = useState(defaultField)
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [sort, setSortKey] = useState('')
  const [dir, setDir] = useState('asc')
  const [state, setState] = useState({ rows: [], total: 0, loading: true, error: '' })
  const [tick, setTick] = useState(0)
  const extraKey = JSON.stringify(extra)

  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1) }, 300); return () => clearTimeout(t) }, [q])

  useEffect(() => {
    let dead = false
    setState((s) => ({ ...s, loading: true, error: '' }))
    const params = new URLSearchParams({ field, q: dq, page, size, ...(sort ? { sort, dir } : {}), ...JSON.parse(extraKey) })
    call(`${path}?${params}`)
      .then((d) => !dead && setState({ rows: d.rows, total: d.total, loading: false, error: '' }))
      .catch((e) => !dead && setState((s) => ({ ...s, loading: false, error: e.message })))
    return () => { dead = true }
  }, [path, field, dq, page, size, sort, dir, extraKey, tick])

  // Clicking a column sorts it ascending; clicking it again flips to descending, and so on.
  const setSort = (key) => { if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc'); else { setSortKey(key); setDir('asc') } setPage(1) }
  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, sort, dir, setSort, field, setField: (f) => { setField(f); setPage(1) }, q, setQ, page, setPage, size, setSize: (n) => { setSize(n); setPage(1) }, reload }
}

export function useCanDelete() {
  const [ok, setOk] = useState(false)
  useEffect(() => { call('/api/auth/me').then((d) => setOk(!!d.user?.canDelete)).catch(() => {}) }, [])
  return ok
}
export function useLookups() {
  const [l, setL] = useState({ regions: [], incharges: [], donorTypes: [] })
  useEffect(() => { call('/api/lookups').then(setL).catch(() => {}) }, [])
  return l
}
