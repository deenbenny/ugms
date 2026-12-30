import { useState } from 'react'
import { Pencil, Trash2, Ban, Check } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups, useUserAdmin } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, FormFooter } from '../../components/ui'

function LeaderForm({ row, onClose, onSaved }) {
  const { incharges, titles = [] } = useLookups()
  const [f, setF] = useState({ incharge: row?.incharge || '', title: row?.title || '', name: row?.name || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/user-admin/lay-leaders/${row.id}`, 'PUT', f) : call('/api/user-admin/lay-leaders', 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Lay Leader' : 'Add Lay Leader'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Incharge:" required>
            {row ? <input className={inputCls} value={f.incharge} disabled readOnly /> : <Select value={f.incharge} onChange={set('incharge')} options={incharges} placeholder="Select Incharge" />}
          </Field>
          <Field label="Title:"><Select value={f.title} onChange={set('title')} options={[{ value: '', label: '— None —' }, ...titles]} placeholder="Select Title" /></Field>
          <Field label="Name:" required><input className={inputCls} placeholder="Enter Lay Leader name" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field>
          {row?.used > 0 && <p className="text-xs text-slate-500">Renaming also updates the {row.used} existing record(s) that carry this lay leader.</p>}
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function LayLeaders() {
  const allowed = useUserAdmin()
  const list = useList('/api/user-admin/lay-leaders', 'name')
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const act = async (fn) => { setError(''); try { await fn(); list.reload() } catch (e) { setError(e.message) } }
  if (!allowed) return null
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort}
        crumb="Users" title="Lay Leaders" desc="Lay leaders working under each incharge; add, rename, disable or delete them" addLabel="Add Lay Leader" onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name'], ['incharge', 'Incharge']]} columnChooser
        rowClass={(r) => (r.active ? '' : 'bg-red-50 text-red-500 dark:bg-red-950/30')}
        columns={[
          { key: 'incharge', label: 'Incharge' }, { key: 'title', label: 'Title' }, { key: 'name', label: 'Lay Leader' },
          { key: 'used', label: 'Used On', default: false, render: (r) => `${r.used} record(s)` }, { key: 'status', label: 'Status' },
        ]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            {row.active
              ? <RoundBtn tone="slate" label="Disable" onClick={() => window.confirm(`Disable ${row.name}? Existing records keep them, but they cannot be chosen again.`) && act(() => call(`/api/user-admin/lay-leaders/${row.id}/disable`, 'PATCH'))}><Ban size={14} /></RoundBtn>
              : <RoundBtn tone="green" label="Enable" onClick={() => act(() => call(`/api/user-admin/lay-leaders/${row.id}/enable`, 'PATCH'))}><Check size={14} /></RoundBtn>}
            <RoundBtn tone="red" label="Delete" onClick={() => window.confirm(`Delete ${row.name}?`) && act(() => call(`/api/user-admin/lay-leaders/${row.id}`, 'DELETE'))}><Trash2 size={14} /></RoundBtn>
          </>
        )} />
      {editing && <LeaderForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
