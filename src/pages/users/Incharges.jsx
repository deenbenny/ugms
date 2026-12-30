import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { call } from '../../api'
import { useList, useUserAdmin } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, FormFooter } from '../../components/ui'

function InchargeForm({ row, onClose, onSaved }) {
  const [name, setName] = useState(row?.name || '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/user-admin/incharges/${row.id}`, 'PUT', { name }) : call('/api/user-admin/incharges', 'POST', { name })); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Incharge' : 'Add Incharge'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Incharge Name:" required><input className={inputCls} placeholder="With title, e.g. Mr. A. Kumar" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
          {row?.used > 0 && <p className="text-xs text-slate-500">Renaming also updates the {row.used} login(s), lay leader(s) and record(s) that use this incharge.</p>}
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function Incharges() {
  const allowed = useUserAdmin()
  const list = useList('/api/user-admin/incharges', 'name')
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const remove = async (row) => {
    if (!window.confirm(`Delete the incharge ${row.name}?`)) return
    setError('')
    try { await call(`/api/user-admin/incharges/${row.id}`, 'DELETE'); list.reload() } catch (e) { setError(e.message) }
  }
  if (!allowed) return null
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort}
        crumb="Users" title="Incharges" desc="Incharges which helps you to add/ rename/ delete the incharge names used across the app" addLabel="Add Incharge" onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name']]} columnChooser
        columns={[{ key: 'name', label: 'Incharge' }, { key: 'lay_leaders', label: 'Lay Leaders' }, { key: 'used', label: 'Used On', render: (r) => `${r.used} item(s)` }]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <RoundBtn tone="red" label="Delete" onClick={() => remove(row)}><Trash2 size={14} /></RoundBtn>
          </>
        )} />
      {editing && <InchargeForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
