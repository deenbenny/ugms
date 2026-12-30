import { useCallback, useEffect, useState } from 'react'
import { call } from '../../api'
import { useUserAdmin } from '../../hooks'
import { PageHeader, Panel, Spinner } from '../../components/ui'
import { Tabs } from '../../components/ui2'

function Group({ g, type, onMerged, onError }) {
  const [keep, setKeep] = useState(g.items[0].id)
  const merge = async () => {
    const remove = g.items.filter((x) => x.id !== keep).map((x) => x.id)
    const k = g.items.find((x) => x.id === keep)
    if (!window.confirm(`Keep ${k.donor_number || k.family_number} and merge ${remove.length} other record(s) into it? The others are deleted, and their ${type === 'members' ? 'donations move' : 'members move'} to the kept record. This cannot be undone.`)) return
    try { await call('/api/admin/duplicates/merge', 'POST', { type, keep_id: keep, remove_ids: remove }); onMerged() } catch (e) { onError(e.message) }
  }
  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded mb-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 dark:bg-slate-700/40 text-sm font-semibold">
        <span className="break-words min-w-0">{g.key}</span>
        <button onClick={merge} className="bg-brand hover:bg-brand-dark text-white text-xs font-semibold rounded px-3 py-1.5 transition duration-200">Merge into selected</button>
      </div>
      <ul className="font-rows text-sm">
        {g.items.map((x) => (
          <li key={x.id} className={`border-t border-slate-200 dark:border-slate-700 ${x.id === keep ? 'bg-emerald-50 dark:bg-emerald-950/20' : ''}`}>
            <label className="flex items-start gap-3 px-4 py-3 cursor-pointer">
              <input type="radio" name={g.key} checked={x.id === keep} onChange={() => setKeep(x.id)} aria-label="Keep this one" className="mt-1 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">{x.name} <span className="font-normal text-slate-500">· {x.donor_number || x.family_number}</span></span>
                <span className="block text-slate-600 dark:text-slate-300 break-words">
                  {type === 'members' ? `${x.family} · ${x.contact || 'no phone'} · PAN ${x.pan || '—'} · ${x.donations} donation(s)` : `${x.region} · ${x.contact || 'no phone'} · ${x.members} member(s)`}
                </span>
                <span className="block text-xs text-slate-500 break-words">{x.incharge}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function Duplicates() {
  const allowed = useUserAdmin()
  const [type, setType] = useState('members')
  const [groups, setGroups] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => { setGroups(null); call(`/api/admin/duplicates?type=${type}`).then((d) => setGroups(d.groups)).catch((e) => setError(e.message)) }, [type])
  useEffect(() => { load() }, [load])
  if (!allowed) return null
  return (
    <>
      <PageHeader title="Duplicates" crumb="Admin" />
      <Panel>
        <Tabs tabs={[['members', 'Members (same phone or PAN)'], ['families', 'Families (same name and region)']]} value={type} onChange={(v) => { setError(''); setType(v) }} />
        <p className="text-sm text-slate-500 my-4">Tick the record to keep in each group, then merge. Missing details (email, PAN, phone...) are copied into the kept member.</p>
        {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
        {!groups ? <Spinner /> : groups.length === 0 ? <p className="text-center text-sm py-6 text-slate-500">No duplicates found.</p>
          : groups.map((g) => <Group key={g.key} g={g} type={type} onMerged={load} onError={setError} />)}
      </Panel>
    </>
  )
}
