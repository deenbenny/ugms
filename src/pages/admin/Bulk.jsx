import { useEffect, useRef, useState } from 'react'
import { call, postFile } from '../../api'
import { useUserAdmin } from '../../hooks'
import { PageHeader, Panel, Field, inputCls, Select } from '../../components/ui'

function SetField({ fields }) {
  const [f, setF] = useState({ table: 'families', field: '', mode: 'value', value: '', copy_from: '', where_field: '', where_value: '' })
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const set = (k) => (v) => { setF((s) => ({ ...s, [k]: v, ...(k === 'table' ? { field: '', copy_from: '', where_field: '' } : {}) })); setPreview(null); setDone('') }
  const opts = Object.entries(fields[f.table] || {}).map(([value, label]) => ({ value, label }))
  const body = (apply) => ({ table: f.table, field: f.field, ...(f.mode === 'copy' ? { copy_from: f.copy_from } : { value: f.value }), where_field: f.where_field, where_value: f.where_value, apply })
  const go = async (apply) => {
    setError(''); setDone('')
    try {
      const r = await call('/api/admin/bulk/set', 'POST', body(apply))
      if (apply) { setDone(`Updated ${r.updated} row(s).`); setPreview(null) } else setPreview(r)
    } catch (e) { setError(e.message) }
  }
  return (
    <Panel>
      <h2 className="font-semibold mb-1">Set one field on many rows</h2>
      <p className="text-sm text-slate-500 mb-4">For example set Country to India for all families, or copy the Family Region into City.</p>
      <div className="grid md:grid-cols-2 gap-x-4 max-w-3xl">
        <Field label="Apply to:"><Select value={f.table} onChange={set('table')} options={[{ value: 'families', label: 'Families' }, { value: 'members', label: 'Members' }]} placeholder="Choose" /></Field>
        <Field label="Field to change:" required><Select value={f.field} onChange={set('field')} options={opts} placeholder="Select field" /></Field>
        <Field label="New value:">
          <div className="flex gap-3 mb-2 text-sm">
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.mode === 'value'} onChange={() => set('mode')('value')} />Type a value</label>
            <label className="flex items-center gap-1.5"><input type="radio" checked={f.mode === 'copy'} onChange={() => set('mode')('copy')} />Copy from another field</label>
          </div>
          {f.mode === 'value' ? <input className={inputCls} placeholder="New value (leave empty to clear)" value={f.value} onChange={(e) => set('value')(e.target.value)} />
            : <Select value={f.copy_from} onChange={set('copy_from')} options={opts} placeholder="Copy from" />}
        </Field>
        <Field label="Only rows where (optional):">
          <div className="flex gap-2"><Select className="flex-1" value={f.where_field} onChange={set('where_field')} options={[{ value: '', label: '— All rows —' }, ...opts]} placeholder="Field" />
            <input className={`${inputCls} flex-1`} placeholder="equals (empty = blank)" value={f.where_value} onChange={(e) => set('where_value')(e.target.value)} disabled={!f.where_field} /></div>
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
      {done && <p className="text-sm text-emerald-600 mb-3">{done}</p>}
      {preview && (
        <div className="text-sm mb-3 border border-slate-200 dark:border-slate-700 rounded p-3 max-w-3xl">
          <p className="font-medium mb-2">{preview.matched} of {preview.total} row(s) will change. First few:</p>
          {preview.sample.map((s) => <p key={s.number} className="text-slate-600 dark:text-slate-300">{s.number} {s.name}: “{s.current || '(blank)'}” → “{s.new || '(blank)'}”</p>)}
        </div>
      )}
      <div className="flex gap-3">
        <button disabled={!f.field || (f.mode === 'copy' && !f.copy_from)} onClick={() => go(false)} className="border border-slate-200 dark:border-slate-600 disabled:opacity-50 text-sm font-medium rounded px-4 py-2.5">Preview</button>
        <button disabled={!preview || !preview.matched} onClick={() => window.confirm(`Change ${preview.matched} row(s)? A backup first (Admin > Backup) is a good idea.`) && go(true)} className="bg-brand hover:bg-brand-dark disabled:opacity-50 text-white text-sm font-semibold rounded px-4 py-2.5 transition duration-200">Apply</button>
      </div>
    </Panel>
  )
}

function CsvUpdate({ csv }) {
  const [table, setTable] = useState('members')
  const [name, setName] = useState('')
  const [res, setRes] = useState(null)
  const [error, setError] = useState('')
  const file = useRef(null)
  const picked = useRef(null)
  const send = async (apply) => {
    setError('')
    const r = await postFile(`/api/admin/bulk/csv?table=${table}${apply ? '&apply=1' : ''}`, picked.current)
    if (!r.ok && !r.data.problems) { setError(r.data.error || 'Upload failed.'); setRes(null); return }
    setRes(r.data.ok ? { done: r.data.updated } : r.data)
    if (!r.ok) setError(r.data.error)
  }
  const info = csv?.[table]
  return (
    <Panel>
      <h2 className="font-semibold mb-1">Update from a CSV file</h2>
      <p className="text-sm text-slate-500 mb-4">Save your Excel sheet as CSV. The first column must be the {info?.key}. Other columns are the fields to change: {info?.fields.join(', ')}. Blank cells are left alone.</p>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="w-44"><Select value={table} onChange={(v) => { setTable(v); setRes(null) }} options={[{ value: 'members', label: 'Members' }, { value: 'families', label: 'Families' }]} placeholder="Choose" /></div>
        <button onClick={() => file.current?.click()} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-4 py-2.5">Choose CSV File…</button>
        <span className="text-sm text-slate-500">{name}</span>
        <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; picked.current = f; setName(f.name); await send(false) }} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
      {res?.done !== undefined && <p className="text-sm text-emerald-600 mb-3">Updated {res.done} row(s).</p>}
      {res?.rows !== undefined && (
        <div className="text-sm mb-3 border border-slate-200 dark:border-slate-700 rounded p-3 max-w-3xl">
          <p className="font-medium">{res.rows} row(s) in the file, {res.to_update} will be updated{res.problem_count ? `, ${res.problem_count} problem(s):` : '.'}</p>
          {res.problems.map((p) => <p key={p} className="text-red-600">{p}</p>)}
          {res.problem_count > res.problems.length && <p className="text-slate-500">…and more.</p>}
        </div>
      )}
      <button disabled={!res || res.rows === undefined || res.problem_count > 0 || !res.to_update} onClick={() => window.confirm(`Update ${res.to_update} row(s)?`) && send(true)} className="bg-brand hover:bg-brand-dark disabled:opacity-50 text-white text-sm font-semibold rounded px-4 py-2.5 transition duration-200">Apply Update</button>
    </Panel>
  )
}

function DonationUser() {
  const [users, setUsers] = useState([])
  const [rec, setRec] = useState('')
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { call('/api/users/options').then((d) => setUsers(Array.isArray(d) ? d.map((u) => u.email || u) : (d.rows || []).map((u) => u.email))).catch(() => {}) }, [])
  const go = async (e) => {
    e.preventDefault(); setError(''); setMsg('')
    try { const r = await call('/api/admin/bulk/donation-user', 'POST', { receipt_number: rec, email }); setMsg(`Receipt ${rec} now belongs to ${email} (was ${r.was}).`) } catch (err) { setError(err.message) }
  }
  return (
    <Panel>
      <h2 className="font-semibold mb-1">Change the user of a donation</h2>
      <p className="text-sm text-slate-500 mb-4">Moves a receipt to another user, for example when it was entered under the wrong login.</p>
      <form onSubmit={go} noValidate className="grid md:grid-cols-2 gap-x-4 max-w-3xl">
        <Field label="Receipt number:" required><input className={inputCls} placeholder="e.g. IRN00000015" value={rec} onChange={(e) => setRec(e.target.value)} /></Field>
        <Field label="New user:" required><Select value={email} onChange={setEmail} options={users} placeholder="Select user" /></Field>
        <div className="md:col-span-2">
          {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
          {msg && <p className="text-sm text-emerald-600 mb-3">{msg}</p>}
          <button type="submit" disabled={!rec || !email} className="bg-brand hover:bg-brand-dark disabled:opacity-50 text-white text-sm font-semibold rounded px-4 py-2.5 transition duration-200">Change User</button>
        </div>
      </form>
    </Panel>
  )
}

export default function Bulk() {
  const allowed = useUserAdmin()
  const [fields, setFields] = useState(null)
  useEffect(() => { call('/api/admin/bulk/fields').then(setFields).catch(() => {}) }, [])
  if (!allowed || !fields) return null
  return (
    <>
      <PageHeader title="Bulk Update" crumb="Admin" />
      <SetField fields={fields} />
      <CsvUpdate csv={fields.csv} />
      <DonationUser />
    </>
  )
}
