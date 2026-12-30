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
    <div className="border border-slate-200 dark:border-slate-700 rounded mb-4">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 dark:bg-slate-700/40 text-sm font-semibold">
        <span>{g.key}</span>
        <button onClick={merge} className="bg-brand hover:bg-brand-dark text-white text-xs font-semibold rounded px-3 py-1.5 transition duration-200">Merge into selected</button>
      </div>
      <table className="w-full text-sm font-rows">
        <tbody>
          {g.items.map((x) => (
            <tr key={x.id} className={`border-t border-slate-200 dark:border-slate-700 ${x.id === keep ? 'bg-emerald-50 dark:bg-emerald-950/20' : ''}`}>
              <td className="px-4 py-2.5 w-10"><input type="radio" name={g.key} checked={x.id === keep} onChange={() => setKeep(x.id)} aria-label="Keep this one" /></td>
              <td className="px-2">{x.donor_number || x.family_number}</td><td className="px-2 font-medium">{x.name}</td>
              {type === 'members'
                ? <><td className="px-2">{x.family}</td><td className="px-2">{x.contact}</td><td className="px-2">{x.pan || '—'}</td><td className="px-2">{x.donations} donation(s)</td></>
                : <><td className="px-2">{x.region}</td><td className="px-2">{x.contact}</td><td className="px-2">{x.members} member(s)</td></>}
              <td className="px-2">{x.incharge}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
