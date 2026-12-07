import { useState } from 'react'
import { call } from '../../api'
import { useList, useLookups } from '../../hooks'
import { ListPage, Modal, Field, inputCls, Select, FormFooter } from '../../components/ui'

function BoxForm({ onClose, onSaved }) {
  const { incharges } = useLookups()
  const [f, setF] = useState({ incharge: '', start: '', end: '', description: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const digits = (k) => (e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '').slice(0, 4) })
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call('/api/boxes', 'POST', f); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title="Add Collection Box" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Box Incharge:" required><Select value={f.incharge} onChange={(v) => setF({ ...f, incharge: v })} options={incharges} placeholder="Select Incharge" /></Field>
          <Field label="Start Number:" required><input className={inputCls} inputMode="numeric" placeholder="Enter 4 digit number" value={f.start} onChange={digits('start')} /></Field>
          <Field label="End Number:" required><input className={inputCls} inputMode="numeric" placeholder="Enter 4 digit number" value={f.end} onChange={digits('end')} /></Field>
          <Field label="Description:"><input className={inputCls} maxLength={200} placeholder="Enter Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function Box() {
  const [status, setStatus] = useState('')
  const list = useList('/api/boxes', 'number', { status })
  const [adding, setAdding] = useState(false)
  return (
    <>
      <ListPage {...list} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        crumb="Collection Box" title="Collection Box" desc="Collection box page which helps you to add/ maintain the collection boxes" addLabel="Add Collection Box" onAdd={() => setAdding(true)}
        searchOptions={[['number', 'Box Number'], ['incharge', 'Incharge']]} columnChooser={false}
        toolbarExtra={<select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-3 text-sm bg-transparent"><option value="">All statuses</option>{['Available', 'Allocated', 'Damaged'].map((s) => <option key={s}>{s}</option>)}</select>}
        columns={[{ key: 'box_number', label: 'Box Number' }, { key: 'incharge', label: 'Incharge' }, { key: 'description', label: 'Description' }, { key: 'status', label: 'Status' }]}
        actions={() => null} />
      {adding && <BoxForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); list.reload() }} />}
    </>
  )
}
