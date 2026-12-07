import { useEffect, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { call } from '../../api'
import { useList } from '../../hooks'
import { ListPage, Modal, Field, inputCls, FormFooter, PageHeader, Panel, RoundBtn, Spinner } from '../../components/ui'
import { Tabs } from '../../components/ui2'

function ItemForm({ kind, label, lockName, row, onClose, onSaved }) {
  const [f, setF] = useState({ name: row?.name || '', description: row?.description || '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await (row ? call(`/api/master/${kind}/${row.id}`, 'PUT', f) : call(`/api/master/${kind}`, 'POST', f)); onSaved() }
    catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={`${row ? 'Edit' : 'Add'} ${label}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Name:" required>
            <input className={`${inputCls} ${row && lockName ? 'bg-slate-50 dark:bg-slate-700/40' : ''}`} readOnly={!!row && lockName} maxLength={80} placeholder="Enter Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
            {row && lockName && <p className="text-xs text-slate-500 mt-1">This name is used by other records, so only the description can be changed.</p>}
          </Field>
          <Field label="Description:"><input className={inputCls} maxLength={200} placeholder="Enter Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

function ItemList({ kind, label, crumb, editable, lockName }) {
  const list = useList(`/api/master/${kind}`, 'name')
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const remove = async (row) => {
    setError('')
    if (!window.confirm(`Delete "${row.name}"?`)) return
    try { await call(`/api/master/${kind}/${row.id}`, 'DELETE'); list.reload() } catch (e) { setError(e.message) }
  }
  return (
    <>
      <ListPage {...list} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize}
        crumb={crumb} title={label} desc={`Maintain the ${label.toLowerCase()} list`} placeholder="Filter Data" addLabel={editable ? `Add ${label}` : undefined} onAdd={() => setEditing('new')}
        searchOptions={[['name', 'Name']]} columnChooser={false}
        columns={[{ key: 'name', label: 'Name' }, { key: 'description', label: 'Description' }]}
        actions={(row) => editable ? (
          <>
            <RoundBtn tone="indigo" label="Edit" onClick={() => setEditing(row)}><Pencil size={14} /></RoundBtn>
            <button title="Delete" aria-label="Delete" onClick={() => remove(row)} className="w-8 h-8 rounded-full flex items-center justify-center bg-red-50 text-red-500"><Trash2 size={14} /></button>
          </>
        ) : null} />
      {editing && <ItemForm kind={kind} label={label} lockName={lockName} row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />}
    </>
  )
}

const ORG = [['name', 'Organization Name'], ['website', 'Website'], ['phone1', 'Phone 1'], ['phone2', 'Phone 2'], ['email1', 'Email 1'], ['email2', 'Email 2'], ['denomination', 'Denomination'], ['nationality', 'Nationality'],
  ['address1', 'Address 1'], ['address2', 'Address 2'], ['address3', 'Address 3'], ['city', 'City'], ['state', 'State'], ['country', 'Country'], ['pin_code', 'PIN Code'], ['description', 'Description']]

function Organization({ crumb }) {
  const [org, setOrg] = useState(null)
  const [edit, setEdit] = useState(false)
  const [error, setError] = useState('')
  const load = () => call('/api/master/organization').then(setOrg).catch((e) => setError(e.message))
  useEffect(() => { load() }, [])
  return (
    <>
      <PageHeader title="Organization" desc="Details of your organization" crumb={crumb} />
      <Panel>
        {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
        {!org ? <Spinner /> : (
          <>
            <div className="flex justify-end mb-4"><button onClick={() => setEdit(true)} className="bg-brand hover:bg-brand-dark text-white text-sm font-semibold rounded px-4 py-2.5">Edit Organization</button></div>
            <dl className="grid md:grid-cols-2 gap-x-10 gap-y-4 text-sm">
              {ORG.map(([k, l]) => <div key={k}><dt className="text-slate-500">{l}</dt><dd className="font-medium mt-1 break-words">{org[k] || '-'}</dd></div>)}
            </dl>
          </>
        )}
      </Panel>
      {edit && <OrgForm org={org} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load() }} />}
    </>
  )
}
function OrgForm({ org, onClose, onSaved }) {
  const [f, setF] = useState(Object.fromEntries(ORG.map(([k]) => [k, org[k] || ''])))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call('/api/master/organization', 'PUT', f); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title="Edit Organization" wide onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4 grid md:grid-cols-2 gap-x-6">
          {ORG.map(([k, l]) => <Field key={k} label={`${l}:`} required={k === 'name'}><input className={inputCls} maxLength={200} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

/** One Master Data section (donor | receipt | task | general): a tab per list. */
export default function MasterData({ group }) {
  const [groups, setGroups] = useState(null)
  const [tab, setTab] = useState('')
  useEffect(() => { call('/api/master/groups').then((g) => { setGroups(g); setTab(g[group].tabs[0].kind) }) }, [group])
  if (!groups || !tab) return <Spinner />
  const g = groups[group], cur = g.tabs.find((t) => t.kind === tab) || g.tabs[0]
  return (
    <>
      <Panel className="!p-0 overflow-x-auto"><Tabs tabs={g.tabs.map((t) => [t.kind, t.label])} value={tab} onChange={setTab} /></Panel>
      {cur.kind === 'organization' ? <Organization crumb="Master Data" /> : <ItemList key={cur.kind} kind={cur.kind} label={cur.label} editable={cur.editable} lockName={cur.lockName} crumb="Master Data" />}
    </>
  )
}
