import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, Undo2 } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups } from '../../hooks'
import { ListPage, Modal, Field, inputCls, Select, FormFooter, RoundBtn, fmtDate } from '../../components/ui'
import { SearchSelect } from '../../components/ui2'

const todayIso = () => new Date().toISOString().slice(0, 10)

function AllocForm({ onClose, onSaved }) {
  const { incharges } = useLookups()
  const [f, setF] = useState({ incharge: '', source: 'Member', donor: null, opening_date: todayIso(), box_mode: 'existing', box_id: '', box_number: '' })
  const [boxes, setBoxes] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  useEffect(() => { if (f.incharge) call(`/api/boxes/options?incharge=${encodeURIComponent(f.incharge)}`).then(setBoxes).catch(() => setBoxes([])); else setBoxes([]); setF((s) => ({ ...s, box_id: '' })) }, [f.incharge])
  const fetchDonors = useCallback((q) => call(`/api/${f.source === 'Member' ? 'members' : 'organizations'}?field=name&q=${encodeURIComponent(q)}&size=10`).then((d) => d.rows.map((r) => ({ id: r.id, label: `${r.name} (${r.donor_number})` }))), [f.source])
  const submit = async (e) => {
    e.preventDefault(); setError('')
    if (!f.donor) return setError('Select a donor.')
    setSaving(true)
    try { await call('/api/allocations', 'POST', { ...f, donor_id: f.donor.id, box_id: Number(f.box_id) }); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  const radio = 'flex items-center gap-2 text-sm'
  return (
    <Modal title="Add Collection Box Allocation" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Box Incharge:" required><Select value={f.incharge} onChange={set('incharge')} options={incharges} placeholder="Select Incharge" /></Field>
          <Field label="Donor Type:">
            <div className="flex gap-6">{['Member', 'Organization'].map((s) => <label key={s} className={radio}><input type="radio" name="src" checked={f.source === s} onChange={() => setF((x) => ({ ...x, source: s, donor: null }))} />{s === 'Member' ? 'Family Member' : s}</label>)}</div>
          </Field>
          <Field label="Donor Name:" required><SearchSelect key={f.source} value={f.donor} onChange={set('donor')} fetcher={fetchDonors} placeholder="Search donor..." /></Field>
          <Field label="Opening Date:" required><input type="date" min={todayIso()} className={inputCls} value={f.opening_date} onChange={(e) => set('opening_date')(e.target.value)} /></Field>
          <Field label="Box Number:" required>
            <div className="flex gap-6 mb-3">{[['existing', 'Existing Box Number'], ['new', 'New Box Number']].map(([v, l]) => <label key={v} className={radio}><input type="radio" name="mode" checked={f.box_mode === v} onChange={() => set('box_mode')(v)} />{l}</label>)}</div>
            {f.box_mode === 'existing'
              ? <Select value={f.box_id} onChange={set('box_id')} options={boxes.map((b) => ({ value: String(b.id), label: b.box_number }))} placeholder={f.incharge ? 'Select Box Number' : 'Select an incharge first'} />
              : <input className={inputCls} inputMode="numeric" placeholder="Enter 4 digit number" value={f.box_number} onChange={(e) => set('box_number')(e.target.value.replace(/\D/g, '').slice(0, 4))} />}
          </Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function RescheduleForm({ row, onClose, onSaved }) {
  const [f, setF] = useState({ reason: '', date: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call(`/api/allocations/${row.id}/reschedule`, 'PATCH', f); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={`Reschedule Box ${row.box_number}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Reason:" required><input className={inputCls} maxLength={200} placeholder="Enter Reason" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} autoFocus /></Field>
          <Field label="Reschedule Date:" required><input type="date" min={todayIso()} className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}
const REASONS = ['Damaged', 'Donor not interested', 'Moved out', 'Others']
function ReturnForm({ row, onClose, onSaved }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call(`/api/allocations/${row.id}/return`, 'PATCH', { reason }); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={`Return Box ${row.box_number}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4"><Field label="Reason:" required><Select value={reason} onChange={setReason} options={REASONS} placeholder="Select Reason" /></Field></div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export default function Allocation() {
  const [status, setStatus] = useState('')
  const list = useList('/api/allocations', 'donor', { status })
  const [modal, setModal] = useState(null) // {type:'add'|'resched'|'return', row}
  const done = () => { setModal(null); list.reload() }
  return (
    <>
      <ListPage {...list} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        crumb="Collection Box" title="Collection Box Allocation" desc="Allocate collection boxes to donors, reschedule the opening or take them back" addLabel="Add Allocation" onAdd={() => setModal({ type: 'add' })}
        searchOptions={[['donor', 'Donor Name'], ['box', 'Box Number'], ['incharge', 'Incharge']]} columnChooser={false}
        toolbarExtra={<select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="border border-slate-200 dark:border-slate-600 rounded px-3 py-3 text-sm bg-transparent"><option value="">All statuses</option>{['Active', 'Returned'].map((s) => <option key={s}>{s}</option>)}</select>}
        columns={[{ key: 'box_number', label: 'Box Number' }, { key: 'donor_name', label: 'Donor' }, { key: 'incharge', label: 'Incharge' }, { key: 'assigned_date', label: 'Assigned', render: (r) => fmtDate(r.assigned_date) },
          { key: 'opening_date', label: 'Opening Date', render: (r) => fmtDate(r.opening_date) }, { key: 'status', label: 'Status', render: (r) => (r.status === 'Returned' ? `Returned (${r.return_reason})` : r.status) }]}
        actions={(row) => row.status === 'Active' ? (
          <>
            <RoundBtn tone="indigo" label="Reschedule" onClick={() => setModal({ type: 'resched', row })}><CalendarClock size={14} /></RoundBtn>
            <RoundBtn tone="green" label="Return" onClick={() => setModal({ type: 'return', row })}><Undo2 size={14} /></RoundBtn>
          </>
        ) : null} />
      {modal?.type === 'add' && <AllocForm onClose={() => setModal(null)} onSaved={done} />}
      {modal?.type === 'resched' && <RescheduleForm row={modal.row} onClose={() => setModal(null)} onSaved={done} />}
      {modal?.type === 'return' && <ReturnForm row={modal.row} onClose={() => setModal(null)} onSaved={done} />}
    </>
  )
}
