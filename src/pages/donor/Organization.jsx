import { useEffect, useState } from 'react'
import { Pencil, Info } from 'lucide-react'
import { call } from '../../api'
import { useList, useLookups } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, PhoneField, FormFooter, fmtDate } from '../../components/ui'

function OrgForm({ row, onClose, onSaved }) {
  const { scope, regions, incharges, donationIncharges = [], donorTypes } = useLookups()
  const [f, setF] = useState({ name: row?.name || '', incharge: row?.lay_leader ? `${row.incharge}_LL_${row.lay_leader}` : (row?.incharge || ''), region: row?.region || '', donor_type: row?.donor_type || '', contact: row?.contact || '', no_mobile: !!row?.no_mobile, pan: row?.pan || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))
  useEffect(() => { if (scope) setF((x) => ({ ...x, incharge: scope })) }, [scope]) // a login linked to an incharge always saves under that incharge
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/organizations/${row.id}`, 'PUT', f) : call('/api/organizations', 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={row ? 'Edit Organization' : 'Add Organization'} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <div className="p-4 grid md:grid-cols-2 gap-x-6">
          <div>
            <Field label="Name:" required><input className={inputCls} placeholder="Enter Name" value={f.name} onChange={(e) => set('name')(e.target.value)} autoFocus /></Field>
            <Field label="Region:" required><Select value={f.region} onChange={set('region')} options={regions} placeholder="Select Region" /></Field>
            <PhoneField contact={f.contact} noMobile={f.no_mobile} onContact={set('contact')} onNoMobile={set('no_mobile')} />
          </div>
          <div>
            <Field label="Incharge:" required>{scope != null ? <input className={inputCls} value={scope} disabled readOnly /> : <Select value={f.incharge} onChange={set('incharge')} options={donationIncharges} placeholder="Select Incharge" />}</Field>
            <Field label="Donor Type:" required><Select value={f.donor_type} onChange={set('donor_type')} options={donorTypes} placeholder="Select Donor Type" /></Field>
            <Field label="PAN Number:"><input className={inputCls} placeholder="Enter PAN Number" maxLength={10} value={f.pan} onChange={(e) => set('pan')(e.target.value.toUpperCase())} /></Field>
          </div>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function Details({ row, onClose }) {
  const items = [['Donor Number', row.donor_number], ['Name', row.name], ['Region', row.region], ['Donor Type', row.donor_type], ['Phone', row.contact && `+91-${row.contact}`], ['Email', row.email], ['Website', row.website], ['PAN', row.pan], ['Incharge', row.incharge], ['Membership Date', fmtDate(row.membership_date)]]
  return (
    <Modal title="Organization Details" onClose={onClose}>
      <dl className="p-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        {items.map(([k, val]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium">{val || '—'}</dd></div>)}
      </dl>
    </Modal>
  )
}

export default function Organization() {
  const list = useList('/api/organizations', 'name')
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        title="Organization" desc="Organization page which helps you to add/ update/ maintain the organization" addLabel="Add Organization" onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name'], ['number', 'Donor Number'], ['phone', 'Phone Number']]}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'donor_number', label: 'Donor Number' },
          { key: 'contact', label: 'Phone', render: (r) => (r.contact ? `+91-${r.contact}` : '') },
          { key: 'email', label: 'Email ID' },
          { key: 'website', label: 'Website' },
          { key: 'incharge', label: 'Incharge', render: (r) => (r.lay_leader ? `${r.incharge}_LL_${r.lay_leader}` : r.incharge) },
          { key: 'membership_date', label: 'Membership Date', render: (r) => fmtDate(r.membership_date) },
          { key: 'address', label: 'Address', default: false },
          { key: 'pan', label: 'PAN No', default: false },
          { key: 'city', label: 'City', default: false },
          { key: 'created_by', label: 'User', default: false },
          { key: 'donor_type', label: 'Donor Type', default: false },
          { key: 'region', label: 'Region', default: false },
        ]}
        actions={(row) => (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <RoundBtn tone="green" label="Details" onClick={() => setViewing(row)}><Info size={14} /></RoundBtn>
          </>
        )} />
      {editing && <OrgForm row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
      {viewing && <Details row={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
