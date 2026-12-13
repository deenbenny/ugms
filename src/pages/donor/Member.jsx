import { useEffect, useRef, useState } from 'react'
import { Pencil, Info, Ellipsis } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, PhoneField, CommunicateField, FormFooter, fmtDate } from '../../components/ui'

function MemberForm({ row, onClose, onSaved }) {
  const { incharges, genders = [], magazines = [] } = useLookups()
  const [families, setFamilies] = useState([])
  useEffect(() => { call('/api/families/options').then(setFamilies).catch(() => {}) }, [])
  const [f, setF] = useState({ family_id: row ? String(row.family_id) : '', name: row?.name || '', contact: row?.contact || '', no_mobile: !!row?.no_mobile, incharge: row?.incharge || '', pan: row?.pan || '', dob: row?.dob || '', wedding_date: row?.wedding_date || '', gender: row?.gender || '', magazine: row?.magazine || '', communicate: row ? !!row.communicate : true })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/members/${row.id}`, 'PUT', f) : call('/api/members', 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Family Member' : 'Add Family Member'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Family Name:" required><Select value={f.family_id} onChange={set('family_id')} options={families.map((x) => ({ value: String(x.id), label: x.name }))} placeholder="Select Family" /></Field>
          <Field label="Member Name:" required><input className={inputCls} placeholder="Enter Name" value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
          <PhoneField noMobileContact="9620591818" contact={f.contact} noMobile={f.no_mobile} onContact={set('contact')} onNoMobile={set('no_mobile')} />
          <Field label="Incharge:" required><Select value={f.incharge} onChange={set('incharge')} options={incharges} placeholder="Select Incharge" /></Field>
          <Field label="PAN Number:"><input className={inputCls} placeholder="Enter PAN Number" maxLength={10} value={f.pan} onChange={(e) => set('pan')(e.target.value.toUpperCase())} /></Field>
          <Field label="Date Of Birth:"><input type="date" max={new Date().toISOString().slice(0, 10)} className={inputCls} value={f.dob} onChange={(e) => set('dob')(e.target.value)} /></Field>
          <Field label="Wedding Anniversary:"><input type="date" max={new Date().toISOString().slice(0, 10)} className={inputCls} value={f.wedding_date} onChange={(e) => set('wedding_date')(e.target.value)} /></Field>
          <Field label="Gender:"><Select value={f.gender} onChange={set('gender')} options={genders} placeholder="Select Gender" /></Field>
          <Field label="Magazine:"><Select value={f.magazine} onChange={set('magazine')} options={magazines} placeholder="Select Magazine" /></Field>
          <CommunicateField value={f.communicate} onChange={set('communicate')} />
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function FilterModal({ value, onApply, onClose }) {
  const [v, setV] = useState(value)
  return (
    <Modal title="Filter Family Member" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onApply(v) }}>
        <div className="p-4 grid grid-cols-2 gap-3">
          <Field label="From Date:"><input type="date" className={inputCls} value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></Field>
          <Field label="To Date:"><input type="date" className={inputCls} value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></Field>
          <Field label="Member Status:">
            <select className={inputCls} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
              <option value="">All</option><option>Active</option><option>InActive</option>
            </select>
          </Field>
        </div>
        <div className="flex justify-center gap-2 px-4 py-4 border-t border-slate-200 dark:border-slate-700">
          <button type="submit" className="bg-brand text-white text-sm font-semibold rounded px-4 py-2.5">Apply</button>
          <button type="button" onClick={() => setV({ from: '', to: '', status: '' })} className="border border-slate-200 dark:border-slate-600 text-sm rounded px-4 py-2.5">Reset</button>
          <button type="button" onClick={onClose} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-4 py-2.5">Close</button>
        </div>
      </form>
    </Modal>
  )
}

function Details({ row, onClose }) {
  const items = [['Donor Number', row.donor_number], ['Family', row.family_name], ['Name', row.name], ['Contact', row.contact && `+91-${row.contact}`], ['Email', row.email], ['PAN', row.pan], ['Incharge', row.incharge], ['Donor Type', row.donor_type], ['Membership Date', fmtDate(row.membership_date)], ['Status', row.status]]
  return (
    <Modal title="Family Member Details" onClose={onClose}>
      <dl className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {items.map(([k, val]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium">{val || '—'}</dd></div>)}
      </dl>
    </Modal>
  )
}

function MoreMenu({ row, onChanged }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const next = row.status === 'Active' ? 'InActive' : 'Active'
  return (
    <div className="relative" ref={ref}>
      <RoundBtn tone="indigo" label="More" onClick={() => setOpen(!open)}><Ellipsis size={14} /></RoundBtn>
      {open && (
        <div className="absolute right-0 mt-1 w-36 bg-white dark:bg-slate-800 shadow-lg border border-slate-200 dark:border-slate-700 rounded z-20 py-1 text-sm">
          <button className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700"
            onClick={async () => { setOpen(false); await call(`/api/members/${row.id}/status`, 'PATCH', { status: next }).catch(() => {}); onChanged() }}>
            Mark {next}
          </button>
        </div>
      )}
    </div>
  )
}

export default function Member() {
  const [filter, setFilter] = useState({ from: '', to: '', status: '' })
  const [showFilter, setShowFilter] = useState(false)
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const active = Object.fromEntries(Object.entries(filter).filter(([, v]) => v))
  const list = useList('/api/members', 'name', active)
  return (
    <>
      <ListPage {...list} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        title="Family Member" desc="Family Member which helps you to add/ update/ maintain the family" addLabel="Add Family Member" onAdd={() => setEditing('new')}
        onFilter={() => setShowFilter(true)} filterActive={Object.keys(active).length > 0}
        searchOptions={[['name', 'Name'], ['number', 'Donor Number'], ['phone', 'Phone Number'], ['family', 'Family'], ['incharge', 'Incharge']]}
        columns={[
          { key: 'donor_number', label: 'Donor Number' },
          { key: 'name', label: 'Member Name' },
          { key: 'contact', label: 'Contact', render: (r) => (r.contact ? `+91-${r.contact}` : '') },
          { key: 'email', label: 'Email ID' },
          { key: 'incharge', label: 'Incharge' },
          { key: 'membership_date', label: 'Membership Date', render: (r) => fmtDate(r.membership_date) },
          { key: 'dob', label: 'Date Of Birth', default: false, render: (r) => fmtDate(r.dob) },
          { key: 'pan', label: 'PAN No', default: false },
          { key: 'donor_type', label: 'Donor Type', default: false },
          { key: 'status', label: 'Status', default: false },
        ]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <RoundBtn tone="green" label="Details" onClick={() => setViewing(row)}><Info size={14} /></RoundBtn>
            <MoreMenu row={row} onChanged={list.reload} />
          </>
        )} />
      {editing && <MemberForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
      {showFilter && <FilterModal value={filter} onClose={() => setShowFilter(false)} onApply={(v) => { setFilter(v); list.setPage(1); setShowFilter(false) }} />}
      {viewing && <Details row={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
