import { useState } from 'react'
import { Pencil, Trash2, KeyRound } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups, useUserAdmin } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, checks, inputCls, Select, FormFooter, fmtDash } from '../../components/ui'

const randomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const a = crypto.getRandomValues(new Uint32Array(10))
  return Array.from(a, (n) => chars[n % chars.length]).join('')
}

function PasswordField({ value, onChange, label = 'Password:' }) {
  const [show, setShow] = useState(true)
  return (
    <Field label={label} required>
      <div className="flex gap-2">
        <input className={inputCls} type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => onChange(randomPassword())} className="shrink-0 border border-slate-200 dark:border-slate-600 text-sm rounded px-3">Generate</button>
        <button type="button" onClick={() => setShow(!show)} className="shrink-0 border border-slate-200 dark:border-slate-600 text-sm rounded px-3">{show ? 'Hide' : 'Show'}</button>
      </div>
    </Field>
  )
}

function UserForm({ row, onClose, onSaved }) {
  const { incharges, regions } = useLookups()
  const [f, setF] = useState({ name: row?.name || '', email: row?.email || '', incharge: row?.incharge || '', mobile: row?.mobile || '', region: row?.region || '', password: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/user-admin/users/${row.id}`, 'PUT', f) : call('/api/user-admin/users', 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit User' : 'Add User'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Name:" required valid={checks.name(f.name)}><input className={inputCls} placeholder="Enter Name" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field>
          <Field label="Email:" required valid={row ? undefined : checks.email(f.email)}><input className={inputCls} type="email" placeholder="Enter Email" value={f.email} onChange={(e) => set('email')(e.target.value)} disabled={!!row} readOnly={!!row} /></Field>
          {!row && <PasswordField value={f.password} onChange={set('password')} />}
          <Field label="Incharge:"><Select value={f.incharge} onChange={set('incharge')} options={[{ value: '', label: '— None —' }, ...incharges]} placeholder="Select Incharge" /></Field>
          <Field label="Mobile:" valid={checks.mobile(f.mobile)}><input className={inputCls} inputMode="numeric" maxLength={10} placeholder="10-digit mobile number" value={f.mobile} onChange={(e) => set('mobile')(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Region:"><Select value={f.region} onChange={set('region')} options={[{ value: '', label: '— None —' }, ...regions]} placeholder="Select Region" /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function ResetForm({ row, onClose, onDone }) {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call(`/api/user-admin/users/${row.id}/password`, 'POST', { password: pw }); setDone(true); onDone() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={`Reset Password: ${row.name || row.email}`} onClose={onClose}>
      {done ? (
        <div className="p-4 text-sm">
          <p className="mb-2">The password was changed. Share it with {row.name || row.email}; they can sign in with it now.</p>
          <p className="font-mono bg-slate-100 dark:bg-slate-900 rounded px-3 py-2 select-all">{pw}</p>
          <div className="flex justify-center pt-4"><button onClick={onClose} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-4 py-2.5">Close</button></div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="p-4">
            <p className="text-sm text-slate-500 mb-4">Set a new password for {row.email}. Their current password stops working.</p>
            <PasswordField label="New Password:" value={pw} onChange={setPw} />
          </div>
          <FormFooter error={error} saving={saving} onClose={onClose} saveLabel="Reset Password" />
        </form>
      )}
    </Modal>
  )
}

export default function Users() {
  const allowed = useUserAdmin()
  const list = useList('/api/user-admin/users', 'name')
  const [editing, setEditing] = useState(null)
  const [resetting, setResetting] = useState(null)
  const [error, setError] = useState('')
  const remove = async (row) => {
    if (!window.confirm(`Delete the login ${row.email}? This cannot be undone.`)) return
    setError('')
    try { await call(`/api/user-admin/users/${row.id}`, 'DELETE'); list.reload() } catch (e) { setError(e.message) }
  }
  if (!allowed) return null
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort}
        crumb="Users" title="Users" addLabel="Add User" onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name'], ['email', 'Email'], ['incharge', 'Incharge']]} columnChooser
        columns={[
          { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'incharge', label: 'Incharge' },
          { key: 'role', label: 'Role' }, { key: 'mobile', label: 'Mobile' }, { key: 'region', label: 'Region', default: false },
          { key: 'created_at', label: 'Created', default: false, render: (r) => fmtDash(String(r.created_at || '').slice(0, 10)) },
        ]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <RoundBtn tone="pink" label="Reset password" onClick={() => setResetting(row)}><KeyRound size={14} /></RoundBtn>
            {row.role !== 'Admin' && <RoundBtn tone="red" label="Delete" onClick={() => remove(row)}><Trash2 size={14} /></RoundBtn>}
          </>
        )} />
      {editing && <UserForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
      {resetting && <ResetForm row={resetting} onClose={() => setResetting(null)} onDone={() => {}} />}
    </>
  )
}
