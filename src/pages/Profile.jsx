import { useEffect, useState } from 'react'
import { Pencil, KeyRound, ChevronRight } from 'lucide-react'
import { call } from '../api'
import { setToken } from '../auth'
import { useLookups } from '../hooks'
import { Card } from '../components/Card'
import { Spinner, fmtDate, Modal, Field, checks, inputCls, Select, FormFooter } from '../components/ui'

const ROLES = { admin: 'Admin', moderator: 'Moderator' }
const initials = (u) => String(u.name || u.email || '?').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

function ProfileForm({ u, onClose, onSaved }) {
  const { regions = [] } = useLookups()
  const [f, setF] = useState({ name: u.name || '', mobile: u.mobile || '', joining_date: u.joining_date || '', region: u.region || '', dob: u.dob || '', address: u.address || '', wedding_date: u.wedding_date || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const today = new Date().toISOString().slice(0, 10)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { const r = await call('/api/auth/me', 'PUT', f); if (r.token) setToken(r.token); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  const date = (k, max) => <input type="date" max={max} className={inputCls} value={f[k]} onChange={(e) => set(k)(e.target.value)} />
  return (
    <Modal title="Edit Profile" onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <div className="p-4 grid md:grid-cols-2 gap-x-6">
          <div className="md:col-span-2"><Field label="Name:" required valid={checks.name(f.name)}><input className={inputCls} placeholder="Enter your name" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field></div>
          <Field label="Mobile No." valid={checks.mobile(f.mobile)}><input className={inputCls} inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" value={f.mobile} onChange={(e) => set('mobile')(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Date of Joining">{date('joining_date')}</Field>
          <Field label="Region"><Select value={f.region} onChange={set('region')} options={regions} placeholder="Select Region" /></Field>
          <Field label="Date of Birth">{date('dob', today)}</Field>
          <Field label="Address"><input className={inputCls} placeholder="Enter Address" value={f.address} onChange={(e) => set('address')(e.target.value)} /></Field>
          <Field label="Wedding Date">{date('wedding_date', today)}</Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function PasswordForm({ onClose, onSaved }) {
  const [f, setF] = useState({ current: '', next: '', again: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault(); setError('')
    if (f.next !== f.again) return setError('The new passwords do not match.')
    setSaving(true)
    try { await call('/api/auth/password', 'POST', { current: f.current, next: f.next }); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title="Change Password" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Current Password:" required><input type="password" autoComplete="current-password" className={inputCls} value={f.current} onChange={set('current')} autoFocus /></Field>
          <Field label="New Password:" required><input type="password" autoComplete="new-password" className={inputCls} placeholder="At least 8 characters" value={f.next} onChange={set('next')} /></Field>
          <Field label="Confirm New Password:" required><input type="password" autoComplete="new-password" className={inputCls} value={f.again} onChange={set('again')} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} saveLabel="Change Password" />
      </form>
    </Modal>
  )
}

export default function Profile() {
  const [u, setU] = useState(null)
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState(false)
  const [changing, setChanging] = useState(false)
  const [done, setDone] = useState(false)
  const load = () => call('/api/auth/me').then((d) => setU(d.user)).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  if (err) return <Card title="Profile"><p className="text-red-600">{err}</p></Card>
  if (!u) return <Spinner />
  const joined = u.joining_date || (u.created_at ? String(u.created_at).slice(0, 10) : '')
  const rows = [
    ['Role', ROLES[u.role] || u.role], ['Mobile No.', u.mobile && `+91 ${u.mobile}`],
    ['Email', u.email], ['Date of Joining', joined && fmtDate(joined)],
    ['Region', u.region], ['Date of Birth', u.dob && fmtDate(u.dob)],
    ['Address', u.address], ['Wedding Date', u.wedding_date && fmtDate(u.wedding_date)],
  ]
  return (
    <>
      <Card title="My Profile">
        <div className="flex flex-col items-center text-center pb-6 border-b border-slate-200 dark:border-slate-700 mb-6">
          <div className="w-20 h-20 rounded-full bg-brand/10 text-brand text-3xl font-bold flex items-center justify-center">{initials(u)}</div>
          <p className="mt-3 text-xl font-semibold text-brand">{u.name || u.email}</p>
          <button onClick={() => setEditing(true)} className="mt-3 flex items-center gap-2 border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-3 py-1.5"><Pencil size={14} />Edit</button>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 text-sm max-w-xl mx-auto">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-slate-500">{k}</dt><dd className="font-medium mt-1 break-words">{v || <span className="text-slate-400 font-normal">-Not added-</span>}</dd></div>
          ))}
        </dl>
        <div className="max-w-xl mx-auto mt-6 pt-4 border-t border-slate-200 dark:border-slate-700">
          <button onClick={() => { setDone(false); setChanging(true) }} className="w-full flex items-center justify-between text-sm font-medium py-2"><span className="flex items-center gap-2"><KeyRound size={16} />Change Password</span><ChevronRight size={18} className="text-slate-400" /></button>
          {done && <p role="status" className="text-sm text-green-600 mt-2">Your password has been changed.</p>}
        </div>
      </Card>
      {changing && <PasswordForm onClose={() => setChanging(false)} onSaved={() => { setChanging(false); setDone(true) }} />}
      {editing && <ProfileForm u={u} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} />}
    </>
  )
}
