import { useEffect, useRef, useState } from 'react'
import { Pencil, Info, Ellipsis, Plus, Trash2 } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups, useCanDelete } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, PhoneField, CommunicateField, FormFooter, fmtDate } from '../../components/ui'

const TODAY = () => new Date().toISOString().slice(0, 10)
const parseContacts = (v) => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : [] } catch { return [] } }

function MagazinePicker({ value, options, onChange }) {
  const sel = value ? value.split(',').filter(Boolean) : []
  const toggle = (m) => onChange((sel.includes(m) ? sel.filter((x) => x !== m) : [...sel, m]).join(','))
  return (
    <div className="flex flex-wrap gap-2 border border-slate-200 dark:border-slate-600 rounded px-3 py-2.5 min-h-[46px]">
      {options.length === 0 && <span className="text-sm text-slate-400">No magazines available</span>}
      {options.map((m) => (
        <button type="button" key={m} onClick={() => toggle(m)} aria-pressed={sel.includes(m)}
          className={`text-xs rounded px-2.5 py-1.5 border ${sel.includes(m) ? 'bg-brand text-white border-brand' : 'border-slate-300 dark:border-slate-600'}`}>{m}</button>
      ))}
    </div>
  )
}

function MemberForm({ row, onClose, onSaved }) {
  const { scope, incharges, donationIncharges = [], genders = [], magazines = [], titles = [], relationships = [], nationalities = [], denominations = [], educations = [], contactTypes = [] } = useLookups()
  const founder = useCanDelete()
  const [families, setFamilies] = useState([])
  useEffect(() => { call('/api/families/options').then(setFamilies).catch(() => {}) }, [])
  const [f, setF] = useState({
    family_id: row ? String(row.family_id) : '', title: row?.title || '',
    first_name: row ? (row.first_name || row.name || '') : '', middle_name: row?.middle_name || '', last_name: row?.last_name || '',
    gender: row?.gender || '', dob: row?.dob || '', relationship: row?.relationship || '',
    contact: row?.contact || '', no_mobile: !!row?.no_mobile, email: row?.email || '', magazine: row?.magazine || '',
    nationality: row?.nationality || '', denomination: row?.denomination || '', education: row?.education || '', occupation: row?.occupation || '',
    wedding_date: row?.wedding_date || '', membership_date: row?.membership_date || TODAY(),
    pan: row?.pan || '', aadhar: row?.aadhar || '', mission_interest: row?.mission_interest || '', incharge: row?.lay_leader ? `${row.incharge}_LL_${row.lay_leader}` : (row?.incharge || ''),
    notes: row?.notes || '', communicate: row ? !!row.communicate : true, additional_contacts: parseContacts(row?.additional_contacts),
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  useEffect(() => { if (scope) setF((x) => ({ ...x, incharge: scope })) }, [scope]) // a login linked to an incharge always saves under that incharge
  const setContact = (i, k, v) => setF((s) => ({ ...s, additional_contacts: s.additional_contacts.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }))
  const [ll, setLl] = useState(row?.lay_leader || '') // a login linked to an incharge picks one of its own lay leaders here
  const base = scope || (row && !founder ? row.incharge : '') // the incharge whose lay leaders can be chosen (the founder picks incharge and lay leader together instead)
  const myLeaders = base ? donationIncharges.filter((o) => o.startsWith(`${base}_LL_`)).map((o) => o.slice(`${base}_LL_`.length)) : []
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    const body = base ? { ...f, incharge: ll ? `${base}_LL_${ll}` : base } : f
    try { await (row ? call(`/api/members/${row.id}`, 'PUT', body) : call('/api/members', 'POST', body)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  const txt = (k, placeholder, extra = {}) => <input className={inputCls} placeholder={placeholder} value={f[k]} onChange={(e) => set(k)(e.target.value)} {...extra} />
  const date = (k) => <input type="date" max={TODAY()} className={inputCls} value={f[k]} onChange={(e) => set(k)(e.target.value)} />
  const ro = (v) => <input className={`${inputCls} bg-slate-50 dark:bg-slate-700/40`} value={v || ''} readOnly />
  return (
    <Modal wide title={row ? 'Edit Family Member' : 'Add Family Member'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-x-6">
          <Field label="Family Name:" required className="md:col-span-2"><Select value={f.family_id} onChange={set('family_id')} options={families.map((x) => ({ value: String(x.id), label: x.name }))} placeholder="Select Family" /></Field>
          <Field label="Donor Title:"><Select value={f.title} onChange={set('title')} options={titles} placeholder="Select Title" /></Field>
          <Field label="First Name:" required>{txt('first_name', 'Enter First Name')}</Field>
          <Field label="Last Name:">{txt('last_name', 'Enter Last Name')}</Field>
          <Field label="Middle Name:">{txt('middle_name', 'Enter Middle Name')}</Field>
          <Field label="Gender:"><Select value={f.gender} onChange={set('gender')} options={genders} placeholder="Select Gender" /></Field>
          <Field label="Date of Birth:">{date('dob')}</Field>
          <Field label="Relationship:"><Select value={f.relationship} onChange={set('relationship')} options={relationships} placeholder="Select Relationship" /></Field>
          <div><PhoneField noMobileContact="9620591818" contact={f.contact} noMobile={f.no_mobile} onContact={set('contact')} onNoMobile={set('no_mobile')} /></div>
          <Field label="Email:">{txt('email', 'Enter Email Address', { type: 'email' })}</Field>
          <Field label="Donor Magazine:"><MagazinePicker value={f.magazine} options={magazines} onChange={set('magazine')} /></Field>
          <Field label="Donor Nationality:"><Select value={f.nationality} onChange={set('nationality')} options={nationalities} placeholder="Select Nationality" /></Field>
          <Field label="Denomination:"><Select value={f.denomination} onChange={set('denomination')} options={denominations} placeholder="Select Denomination" /></Field>
          <Field label="Education:"><Select value={f.education} onChange={set('education')} options={educations} placeholder="Select Education" /></Field>
          <Field label="Occupation:">{txt('occupation', 'Enter Occupation')}</Field>
          <Field label="Wedding Date:">{date('wedding_date')}</Field>
          <Field label="Membership Date:"><input type="date" className={inputCls} value={f.membership_date} onChange={(e) => set('membership_date')(e.target.value)} /></Field>
          <Field label="Membership Status:">{ro(row?.status || 'Active')}</Field>
          <Field label="Donor Number:">{ro(row?.donor_number)}</Field>
          <Field label="PAN Number:">{txt('pan', 'ENTER PAN NUMBER', { maxLength: 10, onChange: (e) => set('pan')(e.target.value.toUpperCase()) })}</Field>
          <Field label="Aadhar Number:">{txt('aadhar', 'Enter Aadhar Number', { inputMode: 'numeric', maxLength: 12, onChange: (e) => set('aadhar')(e.target.value.replace(/\D/g, '')) })}</Field>
          <Field label="Mission Interest:">{txt('mission_interest', 'Enter Mission Interest')}</Field>
          <Field label="Incharge:" required>{scope != null || (row && !founder) ? <input className={inputCls} value={base} disabled readOnly /> : <Select value={f.incharge} onChange={set('incharge')} options={donationIncharges} placeholder="Select Incharge" />}</Field>
          {base ? <Field label="Lay Leader:"><Select value={ll} onChange={setLl} options={[{ value: '', label: '— None —' }, ...myLeaders]} placeholder="Select Lay Leader" /></Field> : null}
          <Field label="Notes:" className="md:col-span-2"><textarea className={inputCls} rows={3} placeholder="Enter Notes" value={f.notes} onChange={(e) => set('notes')(e.target.value)} /></Field>
          <div className="mb-4"><CommunicateField value={f.communicate} onChange={set('communicate')} /></div>
          <div className="mb-4">
            <div className="flex items-center justify-between mb-3">
              <p className="font-semibold text-sm">Additional Contacts :</p>
              <button type="button" aria-label="Add contact" onClick={() => set('additional_contacts')([...f.additional_contacts, { type: '', number: '' }])} className="bg-brand text-white rounded p-2"><Plus size={16} /></button>
            </div>
            {f.additional_contacts.map((c, i) => (
              <div key={i} className="flex gap-2 mb-2 items-center">
                <Select className="w-44 shrink-0" value={c.type} onChange={(v) => setContact(i, 'type', v)} options={contactTypes} placeholder="Select Contact Type" />
                <input className={`${inputCls} !w-20 shrink-0`} value="+91" readOnly aria-label="Country code" />
                <input className={inputCls} inputMode="numeric" maxLength={10} placeholder="Enter Number" value={c.number} onChange={(e) => setContact(i, 'number', e.target.value.replace(/\D/g, ''))} />
                <button type="button" aria-label="Remove contact" onClick={() => set('additional_contacts')(f.additional_contacts.filter((_, j) => j !== i))} className="text-red-500 p-1"><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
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
  const canDelete = useCanDelete()
  const remove = async (row) => {
    if (!window.confirm(`Delete member ${row.donor_number} (${row.name})? This cannot be undone.`)) return
    try { await call(`/api/members/${row.id}`, 'DELETE'); list.reload() } catch (e) { window.alert(e.message) }
  }
  const [viewing, setViewing] = useState(null)
  const active = Object.fromEntries(Object.entries(filter).filter(([, v]) => v))
  const list = useList('/api/members', 'name', active)
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort}
        title="Family Member" desc="Family Member which helps you to add/ update/ maintain the family" addLabel="Add Family Member" onAdd={() => setEditing('new')}
        onFilter={() => setShowFilter(true)} filterActive={Object.keys(active).length > 0}
        searchOptions={[['name', 'Name'], ['number', 'Donor Number'], ['phone', 'Phone Number'], ['family', 'Family'], ['incharge', 'Incharge']]}
        columns={[
          { key: 'donor_number', label: 'Donor Number' },
          { key: 'name', label: 'Member Name', render: (r) => [r.title, r.name].filter(Boolean).join(' ') },
          { key: 'title', label: 'Title', default: false },
          { key: 'contact', label: 'Contact', render: (r) => (r.contact ? `+91-${r.contact}` : '') },
          { key: 'email', label: 'Email ID', default: false },
          { key: 'incharge', label: 'Incharge', render: (r) => (r.lay_leader ? `${r.incharge}_LL_${r.lay_leader}` : r.incharge) },
          { key: 'membership_date', label: 'Membership Date', render: (r) => fmtDate(r.membership_date) },
          { key: 'dob', label: 'Date Of Birth', default: false, render: (r) => fmtDate(r.dob) },
          { key: 'pan', label: 'PAN No', default: false },
          { key: 'donor_type', label: 'Donor Type', default: false },
          { key: 'status', label: 'Status', default: false },
          { key: 'family_name', label: 'Family', default: false },
          { key: 'gender', label: 'Gender', default: false },
          { key: 'relationship', label: 'Relationship', default: false },
          { key: 'nationality', label: 'Donor Nationality', default: false },
          { key: 'education', label: 'Education', default: false },
          { key: 'occupation', label: 'Occupation', default: false },
          { key: 'notes', label: 'Notes', default: false },
        ]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <RoundBtn tone="green" label="Details" onClick={() => setViewing(row)}><Info size={14} /></RoundBtn>
            <MoreMenu row={row} onChanged={list.reload} />
            {canDelete && <RoundBtn tone="red" label="Delete" onClick={() => remove(row)}><Trash2 size={14} /></RoundBtn>}
          </>
        )} />
      {editing && <MemberForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
      {showFilter && <FilterModal value={filter} onClose={() => setShowFilter(false)} onApply={(v) => { setFilter(v); list.setPage(1); setShowFilter(false) }} />}
      {viewing && <Details row={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
