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
          <ul className="border border-slate-200 dark:border-slate-700 font-rows text-sm">
            {rows.map((u) => (
              <li key={u.id} className={`flex items-start justify-between gap-3 px-4 py-3 border-t first:border-t-0 border-slate-200 dark:border-slate-700 ${u.locked ? 'bg-red-50 text-red-500 dark:bg-red-950/30' : ''}`}>
                <div className="min-w-0">
                  <p className="font-medium break-words"><span className={`inline-block w-2.5 h-2.5 rounded-full mr-2 ${u.locked ? 'bg-red-500' : u.online ? 'bg-emerald-500' : 'bg-slate-300'}`} />{u.name || u.email} <span className="font-normal text-slate-500">· {u.locked ? 'Locked' : u.online ? 'Online' : 'Offline'} · {u.role}</span></p>
                  <p className="break-all text-slate-600 dark:text-slate-300">{u.email}{u.incharge ? ` · ${u.incharge}` : ''}</p>
                  <p className="text-xs text-slate-500">Signed in {u.last_login ? `${u.last_login} UTC` : '—'} · Active {u.last_seen ? `${u.last_seen} UTC` : '—'}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <RoundBtn tone="slate" label="Sign out now" onClick={() => act(u.id, 'signout', `Sign ${u.email} out of every device?`)}><LogOut size={14} /></RoundBtn>
                  {u.locked ? <RoundBtn tone="green" label="Unlock" onClick={() => act(u.id, 'unlock')}><Unlock size={14} /></RoundBtn>
                    : <RoundBtn tone="red" label="Lock login" onClick={() => act(u.id, 'lock', `Lock ${u.email}? They are signed out and cannot sign in until unlocked.`)}><Lock size={14} /></RoundBtn>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500 mt-3">"Online" means active in the last 10 minutes. The list refreshes every 30 seconds.</p>
      </Panel>
    </>
  )
}
