import { useState } from 'react'
import { Pencil, Trash2, Check } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups, useCanDelete } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, FormFooter } from '../../components/ui'

function ProgramForm({ row, onClose, onSaved }) {
  const { incharges } = useLookups()
  const [f, setF] = useState({ name: row?.name || '', incharge: row?.incharge || '', description: row?.description || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/programs/${row.id}`, 'PUT', f) : call('/api/programs', 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Program' : 'Add Program'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Program:" required><input className={inputCls} placeholder="Enter Program" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field>
          <Field label="Incharge:" required><Select value={f.incharge} onChange={set('incharge')} options={incharges} placeholder="Select Incharge" /></Field>
          <Field label="Description"><input className={inputCls} placeholder="Enter Description" value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function Program() {
  const founder = useCanDelete()
  const list = useList('/api/programs', 'name')
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const toggle = async (row) => {
    setError('')
    if (row.active && !window.confirm(`Delete program "${row.name}"? You can restore it later.`)) return
    try { await call(`/api/programs/${row.id}${row.active ? '' : '/restore'}`, row.active ? 'DELETE' : 'PATCH'); list.reload() } catch (e) { setError(e.message) }
  }
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        crumb="Program" title="Program" desc="Program page which helps you to add/ update/ maintain the program" addLabel={founder ? "Add Program" : undefined} onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name'], ['description', 'Description'], ['incharge', 'Incharge']]} columnChooser
        rowClass={(r) => (r.active ? '' : 'bg-red-50 text-red-500 dark:bg-red-950/30')}
        columns={[{ key: 'name', label: 'Name' }, { key: 'description', label: 'Description' }, { key: 'incharge', label: 'Incharge' }, { key: 'status', label: 'Status', default: false, render: (r) => (r.active ? 'Active' : 'Deleted') }]}
        actions={(row) => (
          founder ? <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => row.active && setEditing(row)}><Pencil size={14} /></RoundBtn>
            {row.active ? <button title="Delete" aria-label="Delete" onClick={() => toggle(row)} className="w-8 h-8 rounded-full flex items-center justify-center bg-red-50 text-red-500"><Trash2 size={14} /></button>
              : <RoundBtn tone="green" label="Restore" onClick={() => toggle(row)}><Check size={14} /></RoundBtn>}
          </> : null
        )} />
      {editing && <ProgramForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
