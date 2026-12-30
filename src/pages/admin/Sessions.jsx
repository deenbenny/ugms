import { useCallback, useEffect, useState } from 'react'
import { LogOut, Lock, Unlock } from 'lucide-react'
import { call } from '../../api'
import { useUserAdmin } from '../../hooks'
import { PageHeader, Panel, Spinner, RoundBtn } from '../../components/ui'

export default function Sessions() {
  const allowed = useUserAdmin()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => call('/api/admin/sessions').then((d) => setRows(d.rows)).catch((e) => setError(e.message)), [])
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])
  const act = async (id, what, ask) => {
    if (ask && !window.confirm(ask)) return
    setError('')
    try { await call(`/api/admin/sessions/${id}/${what}`, 'POST'); load() } catch (e) { setError(e.message) }
  }
  if (!allowed) return null
  return (
    <>
      <PageHeader title="Sessions" crumb="Admin" />
      <Panel>
        {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
        {!rows ? <Spinner /> : (
          <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-gradient-to-r from-[#3d0f38] to-[#6a1b61] text-white">
                {['Status', 'Name', 'Email', 'Incharge', 'Last Sign-in', 'Last Active', 'Action'].map((h) => <th key={h} className="px-4 py-3.5 text-[13px] font-bold font-menu uppercase text-left tracking-wider">{h}</th>)}
              </tr></thead>
              <tbody className="font-rows">
                {rows.map((u) => (
                  <tr key={u.id} className={`border-t border-slate-200 dark:border-slate-700 h-14 ${u.locked ? 'bg-red-50 text-red-500 dark:bg-red-950/30' : ''}`}>
                    <td className="px-4"><span className="inline-flex items-center gap-2"><span className={`w-2.5 h-2.5 rounded-full ${u.locked ? 'bg-red-500' : u.online ? 'bg-emerald-500' : 'bg-slate-300'}`} />{u.locked ? 'Locked' : u.online ? 'Online' : 'Offline'}</span></td>
                    <td className="px-4 font-medium">{u.name || '—'}</td><td className="px-4">{u.email}</td><td className="px-4">{u.incharge || '—'}</td>
                    <td className="px-4">{u.last_login ? `${u.last_login} UTC` : '—'}</td><td className="px-4">{u.last_seen ? `${u.last_seen} UTC` : '—'}</td>
                    <td className="px-4"><div className="flex gap-2">
                      <RoundBtn tone="slate" label="Sign out now" onClick={() => act(u.id, 'signout', `Sign ${u.email} out of every device?`)}><LogOut size={14} /></RoundBtn>
                      {u.locked ? <RoundBtn tone="green" label="Unlock" onClick={() => act(u.id, 'unlock')}><Unlock size={14} /></RoundBtn>
                        : <RoundBtn tone="red" label="Lock login" onClick={() => act(u.id, 'lock', `Lock ${u.email}? They are signed out and cannot sign in until unlocked.`)}><Lock size={14} /></RoundBtn>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-500 mt-3">"Online" means active in the last 10 minutes. The list refreshes every 30 seconds.</p>
      </Panel>
    </>
  )
}
