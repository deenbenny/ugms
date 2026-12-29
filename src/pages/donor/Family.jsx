import { useEffect, useState } from 'react'
import { Folder, Pencil, Users, Trash2 } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups, useCanDelete } from '../../hooks'
import { FileField } from '../../components/ui2'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, PhoneField, CommunicateField, FormFooter } from '../../components/ui'

function FamilyForm({ row, onClose, onSaved }) {
  const { scope, regions, incharges, donationIncharges = [], titles = [], countries = [], states = [], nationalities = [], donorSources = [] } = useLookups()
  const founder = useCanDelete()
  const [f, setF] = useState({ name: row?.name || '', region: row?.region || '', contact: row?.contact || '', no_mobile: !!row?.no_mobile, incharge: row?.lay_leader ? `${row.incharge}_LL_${row.lay_leader}` : (row?.incharge || ''), communicate: row ? !!row.communicate : true,
    title: row?.title || '', address1: row?.address1 || '', address2: row?.address2 || '', address3: row?.address3 || '', city: row?.city || '', country: row?.country || '', state: row?.state || '', pin_code: row?.pin_code || '',
    nationality: row?.nationality || '', donor_source: row?.donor_source || '', notes: row?.notes || '', scan_file: row?.scan_file || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  useEffect(() => { if (scope) setF((x) => ({ ...x, incharge: scope })) }, [scope]) // a login linked to an incharge always saves under that incharge
  const [ll, setLl] = useState(row?.lay_leader || '') // a login linked to an incharge picks one of its own lay leaders here
  const base = scope || (row && !founder ? row.incharge : '') // the incharge whose lay leaders can be chosen (the founder picks incharge and lay leader together instead)
  const myLeaders = base ? donationIncharges.filter((o) => o.startsWith(`${base}_LL_`)).map((o) => o.slice(`${base}_LL_`.length)) : []
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    const body = base ? { ...f, incharge: ll ? `${base}_LL_${ll}` : base } : f
    try { await (row ? call(`/api/families/${row.id}`, 'PUT', body) : call('/api/families', 'POST', body)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Family' : 'Add Family'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <div className="p-4 grid md:grid-cols-2 gap-x-6">
          <Field label="Family Name:" required><input className={inputCls} placeholder="Enter Family Name" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field>
          {row ? <Field label="Family Number"><input className={inputCls} value={row.family_number || ''} disabled readOnly /></Field> : <div />}
          <Field label="Donor Title:"><Select value={f.title} onChange={set('title')} options={titles} placeholder="Select Title" /></Field>
          <Field label="Address1:"><input className={inputCls} placeholder="Enter Address1" value={f.address1} onChange={(e) => set('address1')(e.target.value)} /></Field>
          <Field label="Address2"><input className={inputCls} placeholder="Enter Address2" value={f.address2} onChange={(e) => set('address2')(e.target.value)} /></Field>
          <Field label="Address3"><input className={inputCls} placeholder="Enter Address3" value={f.address3} onChange={(e) => set('address3')(e.target.value)} /></Field>
          <Field label="City"><input className={inputCls} placeholder="Enter City" value={f.city} onChange={(e) => set('city')(e.target.value)} /></Field>
          <Field label="Country"><Select value={f.country} onChange={set('country')} options={countries} placeholder="Select Country" /></Field>
          <Field label="State"><Select value={f.state} onChange={set('state')} options={states} placeholder="Select State" /></Field>
          <Field label="PIN Code"><input className={inputCls} placeholder="Enter PIN Code" value={f.pin_code} onChange={(e) => set('pin_code')(e.target.value)} /></Field>
          <Field label="Donor Nationality"><Select value={f.nationality} onChange={set('nationality')} options={nationalities} placeholder="Select Nationality" /></Field>
          <Field label="Donor Source"><Select value={f.donor_source} onChange={set('donor_source')} options={donorSources} placeholder="Select Donor Source" /></Field>
          <Field label="Family Region:" required><Select value={f.region} onChange={set('region')} options={regions} placeholder="Select / Search Region" /></Field>
          <PhoneField noMobileContact="9620591818" contact={f.contact} noMobile={f.no_mobile} onContact={set('contact')} onNoMobile={set('no_mobile')} />
          <Field label="Incharge:" required>{scope != null || (row && !founder) ? <input className={inputCls} value={base} disabled readOnly /> : <Select value={f.incharge} onChange={set('incharge')} options={donationIncharges} placeholder="Select / Search Incharge" />}</Field>
          {base ? <Field label="Lay Leader:"><Select value={ll} onChange={setLl} options={[{ value: '', label: '— None —' }, ...myLeaders]} placeholder="Select Lay Leader" /></Field> : null}
          <CommunicateField value={f.communicate} onChange={set('communicate')} />
          <div className="md:col-span-2"><Field label="Notes"><textarea rows={3} className={inputCls} placeholder="Enter notes" value={f.notes} onChange={(e) => set('notes')(e.target.value)} /></Field></div>
          <div className="md:col-span-2"><Field label="Scanned Copy of the form:"><FileField file={f.scan_file} onChange={set('scan_file')} /></Field></div>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function FamilyMembers({ family, onClose }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { call(`/api/members?family_id=${family.id}&size=100`).then((d) => setRows(d.rows)).catch((e) => setError(e.message)) }, [family.id])
  const th = 'px-3 py-2 text-xs font-semibold uppercase text-left tracking-wide'
  return (
    <Modal title={`Members of ${family.name} (${family.family_number})`} onClose={onClose} wide>
      <div className="p-4">
        {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : rows === null ? <p className="text-sm text-slate-500">Loading…</p> : (
          <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/40"><tr><th className={th}>S.No</th><th className={th}>Member No</th><th className={th}>Name</th><th className={th}>Relationship</th><th className={th}>Gender</th><th className={th}>Contact</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={7} className="text-center py-6 text-slate-500">No members in this family</td></tr>}
                {rows.map((m, i) => <tr key={m.id} className="border-t border-slate-200 dark:border-slate-700"><td className="px-3 py-2">{i + 1}</td><td className="px-3">{m.donor_number}</td><td className="px-3 font-medium">{m.name}</td><td className="px-3">{m.relationship}</td><td className="px-3">{m.gender}</td><td className="px-3">{m.contact ? `+91-${m.contact}` : ''}</td><td className="px-3">{m.status}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-sm mt-3">Total members : {rows ? rows.length : 0}</p>
        <div className="flex justify-end mt-3"><button type="button" onClick={onClose} className="border border-slate-300 dark:border-slate-600 rounded px-4 py-2 text-sm">Close</button></div>
      </div>
    </Modal>
  )
}

export default function Family() {
  const list = useList('/api/families', 'name')
  const [editing, setEditing] = useState(null) // null | 'new' | row
  const [viewing, setViewing] = useState(null)
  const canDelete = useCanDelete()
  const remove = async (row) => {
    if (!window.confirm(`Delete family ${row.family_number} (${row.name}) and all its members? This cannot be undone.`)) return
    try { await call(`/api/families/${row.id}`, 'DELETE'); list.reload() } catch (e) { window.alert(e.message) }
  }
  return (
    <>
      <ListPage {...list} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort} columnFilters={list.filters} onColumnFilter={list.setColumnFilter}
        title="Family" desc="Family which helps you to add/ update/ maintain the family" addLabel="Add Family" onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name'], ['number', 'Family Number'], ['phone', 'Phone Number']]}
        columns={[
          { key: 'family_number', label: 'Family Number' },
          { key: 'name', label: 'Family Name', render: (r) => [r.title, r.name].filter(Boolean).join(' ') },
          { key: 'title', label: 'Title', default: false },
          { key: 'region', label: 'Family Region' },
          { key: 'nationality', label: 'Donor Nationality' },
          { key: 'contact', label: 'Contact', default: false, render: (r) => (r.contact ? `+91-${r.contact}` : '') },
          { key: 'incharge', label: 'Incharge', default: false, render: (r) => (r.lay_leader ? `${r.incharge}_LL_${r.lay_leader}` : r.incharge) },
          { key: 'address1', label: 'Address1', default: false },
          { key: 'address2', label: 'Address2', default: false },
          { key: 'address3', label: 'Address3', default: false },
          { key: 'city', label: 'City', default: false },
          { key: 'state', label: 'State', default: false },
          { key: 'country', label: 'Country', default: false },
          { key: 'pin_code', label: 'PIN Code', default: false },
          { key: 'donor_source', label: 'Donor Source', default: false },
          { key: 'notes', label: 'Notes', default: false },
        ]}
        columnChooser
        actions={(row) => (
          <>
            <RoundBtn tone="pink" label="Folder"><Folder size={14} /></RoundBtn>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <RoundBtn tone="green" label="View member details" onClick={() => setViewing(row)}><Users size={14} /></RoundBtn>
            {canDelete && <RoundBtn tone="red" label="Delete" onClick={() => remove(row)}><Trash2 size={14} /></RoundBtn>}
          </>
        )} />
      {viewing && <FamilyMembers family={viewing} onClose={() => setViewing(null)} />}
      {editing && <FamilyForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}
