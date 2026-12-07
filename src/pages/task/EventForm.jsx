import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { call } from '../../api'
import { useLookups } from '../../hooks'
import { Field, inputCls, Select, Spinner } from '../../components/ui'
import { PageCard, SearchSelect, useUsers } from '../../components/ui2'

export default function EventForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const { regions, recurring } = useLookups()
  const users = useUsers()
  const [loading, setLoading] = useState(!!id)
  const [f, setF] = useState({ title: '', description: '', user_email: '', region: '', start_date: '', end_date: '', start_time: '', end_time: '', recurring: 'Once' })
  const [audience, setAudience] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    if (!id) return
    call(`/api/events/${id}`).then((e) => {
      setF({ title: e.title, description: e.description, user_email: e.user_email, region: e.region, start_date: e.start_date, end_date: e.end_date, start_time: e.start_time, end_time: e.end_time, recurring: e.recurring })
      setAudience(e.audience.map((m) => ({ id: m.id, label: m.name })))
      setLoading(false)
    }).catch((err) => { setError(err.message); setLoading(false) })
  }, [id])

  const fetchMembers = useCallback((q) => call(`/api/members?field=name&q=${encodeURIComponent(q)}&size=10`).then((d) => d.rows.map((r) => ({ id: r.id, label: `${r.name} (${r.donor_number})` }))), [])
  const once = f.recurring === 'Once'
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    const body = { ...f, end_date: once ? '' : f.end_date, audience: audience.map((a) => a.id) }
    try { await (id ? call(`/api/events/${id}`, 'PUT', body) : call('/api/events', 'POST', body)); nav('/task/event') }
    catch (err) { setError(err.message); setSaving(false) }
  }
  if (loading) return <PageCard title="Edit Event" backTo="/task/event"><Spinner /></PageCard>
  return (
    <PageCard title={id ? 'Edit Event' : 'Add Event'} backTo="/task/event">
      <form onSubmit={submit} noValidate>
        <div className="grid md:grid-cols-2 gap-x-6">
          <Field label="Title:" required><input className={inputCls} placeholder="Enter Title" value={f.title} onChange={(e) => set('title')(e.target.value)} autoFocus /></Field>
          <Field label="Description:"><textarea rows={1} className={inputCls} placeholder="Enter Description" value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
          <Field label="User:" required><Select value={f.user_email} onChange={set('user_email')} options={users} placeholder="Select User" /></Field>
          <Field label="Region:" required><Select value={f.region} onChange={set('region')} options={regions || []} placeholder="Select Region" /></Field>
          <Field label="Start Date:" required><input type="date" className={inputCls} value={f.start_date} onChange={(e) => set('start_date')(e.target.value)} /></Field>
          <Field label="End Date:"><input type="date" min={f.start_date} className={`${inputCls} disabled:bg-slate-50 dark:disabled:bg-slate-700/40`} disabled={once} title={once ? 'Choose a recurring type to set an end date' : ''} value={once ? '' : f.end_date} onChange={(e) => set('end_date')(e.target.value)} /></Field>
          <Field label="Start Time:" required><input type="time" className={inputCls} value={f.start_time} onChange={(e) => set('start_time')(e.target.value)} /></Field>
          <Field label="End Time:"><input type="time" className={inputCls} value={f.end_time} onChange={(e) => set('end_time')(e.target.value)} /></Field>
          <Field label="Recurring Type:" required><Select value={f.recurring} onChange={(v) => set('recurring')(v || 'Once')} options={recurring || ['Once']} placeholder="Once" /></Field>
          <Field label="Target Audience:"><SearchSelect multiple value={audience} onChange={setAudience} fetcher={fetchMembers} placeholder="Select family member..." /></Field>
        </div>
        {error && <p role="alert" className="text-sm text-red-600 text-center mb-3">{error}</p>}
        <div className="flex justify-center gap-2 border-t border-slate-200 dark:border-slate-700 pt-4">
          <button type="submit" disabled={saving} className="bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded px-5 py-2.5">{saving ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={() => nav('/task/event')} className="bg-indigo-50 text-brand text-sm font-medium rounded px-5 py-2.5">Close</button>
        </div>
      </form>
    </PageCard>
  )
}
