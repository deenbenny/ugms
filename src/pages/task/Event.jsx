import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus, ListFilter, ChevronDown, Pencil, Power, MapPin, Clock, Users, Repeat } from 'lucide-react'
import { call } from '../../api'
import { useLookups } from '../../hooks'
import { PageHeader, Panel, Spinner, fmtDate } from '../../components/ui'

export default function Event() {
  const nav = useNavigate()
  const { regions } = useLookups()
  const [region, setRegion] = useState('')
  const [status, setStatus] = useState('All')
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t) }, [q])
  const load = useCallback(() => {
    setRows(null); setError('')
    call(`/api/events?${new URLSearchParams({ region, status, q: dq })}`).then(setRows).catch((e) => { setError(e.message); setRows([]) })
  }, [region, status, dq])
  useEffect(load, [load])
  const toggle = async (e) => {
    if (e.active && !window.confirm(`Deactivate "${e.title}"?`)) return
    try { await call(`/api/events/${e.id}/status`, 'PATCH', { active: !e.active }); load() } catch (err) { setError(err.message) }
  }
  return (
    <>
      <PageHeader title="Event" desc="Event page which helps you to add/ update/ maintain the event" crumb="Task" />
      <Panel className="!py-6">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-semibold">Region:
            <select value={region} onChange={(e) => setRegion(e.target.value)} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-3 bg-transparent font-normal min-w-[10rem]">
              <option value="">All</option>{(regions || []).map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <div className="relative flex-1 min-w-[14rem] max-w-md">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search By Name" className="w-full border border-slate-200 dark:border-slate-600 rounded px-4 py-3 text-sm bg-transparent focus:outline-none focus:border-brand" />
            <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <label className="flex items-center gap-2 bg-indigo-100 text-brand text-sm rounded px-3 py-2.5 relative"><ListFilter size={14} />
              <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="appearance-none bg-transparent pr-4 focus:outline-none"><option>All</option><option>Active</option><option>Inactive</option></select>
              <ChevronDown size={12} className="absolute right-3 pointer-events-none" /></label>
            <button onClick={() => nav('/task/event/add')} className="flex items-center gap-2 bg-brand hover:bg-brand-dark text-white text-sm font-semibold rounded px-4 py-2.5"><Plus size={16} />Add Event</button>
          </div>
        </div>
      </Panel>
      {error && <p role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
      {rows === null ? <Panel><Spinner /></Panel> : rows.length === 0 ? <Panel><p className="text-center text-sm">No Event Available</p></Panel> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {rows.map((e) => (
            <article key={e.id} className={`bg-white dark:bg-slate-800 rounded shadow-sm p-5 ${e.active ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{e.title}</h3>
                <div className="flex gap-2 shrink-0">
                  <button title="Edit" aria-label={`Edit ${e.title}`} onClick={() => nav(`/task/event/${e.id}/edit`)} className="w-8 h-8 rounded-full bg-indigo-50 text-brand flex items-center justify-center"><Pencil size={14} /></button>
                  <button title={e.active ? 'Deactivate' : 'Activate'} aria-label={`${e.active ? 'Deactivate' : 'Activate'} ${e.title}`} onClick={() => toggle(e)} className={`w-8 h-8 rounded-full flex items-center justify-center ${e.active ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-500'}`}><Power size={14} /></button>
                </div>
              </div>
              {e.description && <p className="text-sm text-slate-500 mt-1">{e.description}</p>}
              <ul className="text-sm mt-4 space-y-2">
                <li className="flex items-center gap-2"><Clock size={14} className="text-slate-400" />{fmtDate(e.start_date)}{e.end_date && ` – ${fmtDate(e.end_date)}`}, {e.start_time}{e.end_time && ` – ${e.end_time}`}</li>
                <li className="flex items-center gap-2"><MapPin size={14} className="text-slate-400" />{e.region}</li>
                <li className="flex items-center gap-2"><Repeat size={14} className="text-slate-400" />{e.recurring}</li>
                <li className="flex items-center gap-2"><Users size={14} className="text-slate-400" />{e.audience_count} invited</li>
              </ul>
              {!e.active && <p className="text-xs font-semibold text-red-500 mt-3">INACTIVE</p>}
            </article>
          ))}
        </div>
      )}
    </>
  )
}
