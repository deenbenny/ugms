import { useCallback, useEffect, useState } from 'react'
import { Search, FileText, Bell, CheckCircle2, RotateCcw } from 'lucide-react'
import { call } from '../../api'
import { PageHeader, Panel, Spinner, Modal, Field, inputCls, FormFooter, fmtDate } from '../../components/ui'
import { Tabs } from '../../components/ui2'

function ReminderModal({ activity, onClose, onSaved }) {
  const [at, setAt] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call(`/api/activities/${activity.id}/reminders`, 'POST', { remind_at: at, note }); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title="Add Reminder" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Remind me on:" required><input type="datetime-local" className={inputCls} value={at} onChange={(e) => setAt(e.target.value)} autoFocus /></Field>
          <Field label="Note"><input className={inputCls} maxLength={200} placeholder="Enter note" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function Activity() {
  const [tab, setTab] = useState('received')
  const [status, setStatus] = useState('All')
  const [q, setQ] = useState('')
  const [dq, setDq] = useState('')
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [sel, setSel] = useState(null)
  const [detail, setDetail] = useState(null)
  const [adding, setAdding] = useState(false)

  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t) }, [q])
  const load = useCallback(() => {
    setRows(null); setError('')
    call(`/api/activities?${new URLSearchParams({ tab, status, q: dq })}`).then(setRows).catch((e) => { setError(e.message); setRows([]) })
  }, [tab, status, dq])
  useEffect(load, [load])
  useEffect(() => { setSel(null); setDetail(null) }, [tab])
  const loadDetail = useCallback((id) => call(`/api/activities/${id}`).then(setDetail).catch((e) => setError(e.message)), [])
  useEffect(() => { if (sel) loadDetail(sel) }, [sel, loadDetail])

  const setDone = async (done) => {
    try { await call(`/api/activities/${detail.id}/status`, 'PATCH', { status: done ? 'Completed' : 'Pending' }); loadDetail(detail.id); load() } catch (e) { setError(e.message) }
  }

  return (
    <>
      <PageHeader title="Activity" desc="Activity page which helps you to add/ update/ maintain the activity" crumb="Task" />
      <Panel className="!p-0">
        <Tabs value={tab} onChange={setTab} tabs={[['received', 'Activity Received'], ['assigned', 'Activity Assigned']]} />
        <div className="grid lg:grid-cols-[minmax(0,26rem)_1fr] gap-6 p-6">
          <div>
            <div className="flex border border-slate-200 dark:border-slate-600 rounded mb-5">
              <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="w-28 px-3 py-3 text-sm bg-transparent border-r border-slate-200 dark:border-slate-600 focus:outline-none">
                <option>All</option><option>Pending</option><option>Completed</option>
              </select>
              <div className="relative flex-1">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by Title" className="w-full h-full px-4 text-sm bg-transparent focus:outline-none" />
                <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            </div>
            <h2 className="text-sm font-semibold uppercase px-1 mb-3">List of Activities</h2>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            {rows === null ? <Spinner /> : rows.length === 0 ? <p className="text-center text-sm py-8">No data found</p> : (
              <ul className="space-y-2">
                {rows.map((a) => (
                  <li key={a.id}>
                    <button onClick={() => setSel(a.id)} className={`w-full text-left border rounded px-4 py-3 ${sel === a.id ? 'border-brand bg-indigo-50/50 dark:bg-slate-700/40' : 'border-slate-200 dark:border-slate-700 hover:border-brand'}`}>
                      <span className="flex items-center justify-between gap-2"><span className="font-medium text-sm">{a.title}</span>
                        <span className={`text-xs font-semibold rounded px-2 py-0.5 ${a.status === 'Completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>{a.status}</span></span>
                      <span className="block text-xs text-slate-500 mt-1">{tab === 'received' ? `From ${a.assigned_by}` : `To ${a.assigned_to}`}{a.due_date && ` · Due ${fmtDate(a.due_date)}`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className={`rounded min-h-[13rem] ${detail ? 'border border-slate-200 dark:border-slate-700 p-6' : 'border-2 border-dashed border-slate-200 dark:border-slate-600 flex flex-col items-center justify-center bg-slate-50/60 dark:bg-slate-800'}`}>
            {!detail ? (
              <>
                <div className="w-16 h-16 rounded-full bg-white dark:bg-slate-700 shadow flex items-center justify-center text-slate-400 mb-4"><FileText size={28} /></div>
                <p className="text-sm font-semibold uppercase text-slate-600 dark:text-slate-300">Select an activity to begin</p>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold">{detail.title}</h2>
                  <button onClick={() => setDone(detail.status !== 'Completed')} className="flex items-center gap-2 text-sm font-medium border border-slate-200 dark:border-slate-600 rounded px-3 py-2 shrink-0">
                    {detail.status === 'Completed' ? <><RotateCcw size={14} />Mark Pending</> : <><CheckCircle2 size={14} />Mark Completed</>}
                  </button>
                </div>
                <p className="text-sm mt-3 whitespace-pre-wrap">{detail.description || <span className="text-slate-500">No description.</span>}</p>
                <dl className="grid grid-cols-2 gap-3 text-sm mt-5">
                  <div><dt className="text-slate-500">Assigned by</dt><dd className="font-medium break-all">{detail.assigned_by}</dd></div>
                  <div><dt className="text-slate-500">Assigned to</dt><dd className="font-medium break-all">{detail.assigned_to}</dd></div>
                  <div><dt className="text-slate-500">Due date</dt><dd className="font-medium">{fmtDate(detail.due_date) || '—'}</dd></div>
                  <div><dt className="text-slate-500">Status</dt><dd className="font-medium">{detail.status}</dd></div>
                </dl>
                <div className="flex items-center justify-between mt-6 mb-2"><h3 className="font-semibold text-sm">Reminders</h3>
                  <button onClick={() => setAdding(true)} className="flex items-center gap-1 text-brand text-sm font-medium"><Bell size={14} />Add Reminder</button></div>
                {detail.reminders.length === 0 ? <p className="text-sm text-slate-500">No reminders.</p> : (
                  <ul className="text-sm divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700">
                    {detail.reminders.map((r) => <li key={r.id} className="px-3 py-2"><span className="font-medium">{r.remind_at.replace('T', ' ')}</span>{r.note && <span className="text-slate-500"> — {r.note}</span>}</li>)}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      </Panel>
      {adding && detail && <ReminderModal activity={detail} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); loadDetail(detail.id) }} />}
    </>
  )
}
