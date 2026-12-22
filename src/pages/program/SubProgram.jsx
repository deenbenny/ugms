import { useEffect, useState } from 'react'
import { Pencil, Trash2, Check } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups, useCanDelete } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, FormFooter, inr } from '../../components/ui'

function SubForm({ row, onClose, onSaved }) {
  const { incharges, fiscalYears } = useLookups()
  const [programs, setPrograms] = useState([])
  useEffect(() => { call('/api/programs/options').then(setPrograms).catch(() => {}) }, [])
  const [f, setF] = useState({ name: row?.name || '', program_id: row ? String(row.program_id) : '', fiscal_year: row?.fiscal_year || '', budget_amount: row ? String(row.budget_amount) : '', incharge: row?.incharge || '', description: row?.description || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/sub-programs/${row.id}`, 'PUT', f) : call('/api/sub-programs', 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Sub Program' : 'Add Sub Program'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="SubProgram:" required><input className={inputCls} placeholder="Enter SubProgram" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field>
          <Field label="Program:" required><Select value={f.program_id} onChange={set('program_id')} options={programs.map((p) => ({ value: String(p.id), label: p.name }))} placeholder="Select Program" /></Field>
          <Field label="Fiscal Year:" required><Select value={f.fiscal_year} onChange={set('fiscal_year')} options={fiscalYears || []} placeholder="Select Fiscal Year" /></Field>
          <Field label="Budget Amount:" required><input className={inputCls} type="number" min="0" step="0.01" placeholder="Enter Budget Amount" value={f.budget_amount} onChange={(e) => set('budget_amount')(e.target.value)} /></Field>
          <Field label="Incharge:" required><Select value={f.incharge} onChange={set('incharge')} options={incharges} placeholder="Select Incharge" /></Field>
          <Field label="Description"><input className={inputCls} placeholder="Enter Description" value={f.description} onChange={(e) => set('description')(e.target.value)} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function SubProgram() {
  const founder = useCanDelete()
  const [programId, setProgramId] = useState('')
  const [programs, setPrograms] = useState([])
  useEffect(() => { call('/api/programs/options').then(setPrograms).catch(() => {}) }, [])
  const list = useList('/api/sub-programs', 'name', programId ? { program_id: programId } : {})
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const toggle = async (row) => {
    setError('')
    if (row.active && !window.confirm(`Delete sub program "${row.name}"? You can restore it later.`)) return
    try { await call(`/api/sub-programs/${row.id}${row.active ? '' : '/restore'}`, row.active ? 'DELETE' : 'PATCH'); list.reload() } catch (e) { setError(e.message) }
  }
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={(n) => list.setSize(n)}
        crumb="Program" title="Sub-Program" desc="SubProgram page which helps you to add/ update/ maintain the subprogram" addLabel={founder ? "Add Sub Program" : undefined} onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name'], ['description', 'Description'], ['incharge', 'Incharge']]} columnChooser
        toolbarExtra={
          <label className="flex items-center gap-3 text-sm ml-4">Program:
            <select value={programId} onChange={(e) => { setProgramId(e.target.value); list.setPage(1) }} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-2.5 bg-transparent min-w-[11rem]">
              <option value="">All</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        }
        rowClass={(r) => (r.active ? '' : 'bg-red-50 text-red-500 dark:bg-red-950/30')}
        columns={[
          { key: 'name', label: 'Name' }, { key: 'description', label: 'Description' }, { key: 'incharge', label: 'Incharge' },
          { key: 'program_name', label: 'Program' }, { key: 'fiscal_year', label: 'Fiscal Year' }, { key: 'budget_amount', label: 'Budget Amount', render: (r) => inr(r.budget_amount) },
          { key: 'status', label: 'Status', default: false, render: (r) => (r.active ? 'Active' : 'Deleted') },
        ]}
        actions={(row) => (
          founder ? <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => row.active && setEditing(row)}><Pencil size={14} /></RoundBtn>
            {row.active ? <button title="Delete" aria-label="Delete" onClick={() => toggle(row)} className="w-8 h-8 rounded-full flex items-center justify-center bg-red-50 text-red-500"><Trash2 size={14} /></button>
              : <RoundBtn tone="green" label="Restore" onClick={() => toggle(row)}><Check size={14} /></RoundBtn>}
          </> : null
        )} />
      {editing && <SubForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
