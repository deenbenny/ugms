import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Trash2, RotateCcw } from 'lucide-react'
import { call, download, postFile } from '../../api'
import { useUserAdmin } from '../../hooks'
import { PageHeader, Panel, Spinner, RoundBtn } from '../../components/ui'

const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export default function Backup() {
  const allowed = useUserAdmin()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef(null)
  const load = useCallback(() => call('/api/admin/backups').then((d) => setRows(d.rows)).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  const run = async (fn, done) => {
    setError(''); setMsg(''); setBusy(true)
    try { const r = await fn(); setMsg(done(r)); load() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const restoreAsk = (what) => {
    const t = window.prompt(`Restoring REPLACES ALL current data with ${what}. A safety backup of today's data is made first.\n\nType RESTORE to continue.`)
    return t === 'RESTORE'
  }
  const restoreResult = (r) => `Restored ${r.rows} rows in ${r.tables} tables. A safety copy of the previous data was saved as ${r.safety}. Please sign in again.`
  if (!allowed) return null
  return (
    <>
      <PageHeader title="Backup & Restore" crumb="Admin" />
      <Panel>
        <div className="flex flex-wrap gap-3 mb-4">
          <button disabled={busy} onClick={() => run(() => call('/api/admin/backups', 'POST'), (r) => `Backup saved: ${r.name}`)} className="bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded px-4 py-2.5 transition duration-200">Back Up Now</button>
          <button disabled={busy} onClick={() => file.current?.click()} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-4 py-2.5">Restore From a File…</button>
          <input ref={file} type="file" accept=".gz,.json.gz" hidden onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (f && restoreAsk(`the file ${f.name}`)) run(async () => { const r = await postFile('/api/admin/restore?confirm=RESTORE', f); if (!r.ok) throw new Error(r.data.error || 'Restore failed.'); return r.data }, restoreResult)
          }} />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">A backup is made automatically every day and the last 14 are kept. Backups are stored on the server, so also download one now and then and keep it somewhere safe.</p>
        {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
        {msg && <p className="text-sm text-emerald-600 mb-3">{msg}</p>}
        {!rows ? <Spinner /> : (
          <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="bg-gradient-to-r from-[#3d0f38] to-[#6a1b61] text-white">
                {['Type', 'Created (UTC)', 'Size', 'File', 'Action'].map((h) => <th key={h} className="px-4 py-3.5 text-[13px] font-bold font-menu uppercase text-left tracking-wider">{h}</th>)}
              </tr></thead>
              <tbody className="font-rows">
                {rows.length === 0 && <tr><td colSpan={5} className="text-center py-8 text-slate-500">No backups yet</td></tr>}
                {rows.map((b) => (
                  <tr key={b.name} className="border-t border-slate-200 dark:border-slate-700 h-14">
                    <td className="px-4 capitalize">{b.kind === 'prerestore' ? 'Before restore' : b.kind === 'auto' ? 'Automatic' : 'Manual'}</td>
                    <td className="px-4">{b.created}</td><td className="px-4">{kb(b.size)}</td><td className="px-4 text-xs break-all">{b.name}</td>
                    <td className="px-4"><div className="flex gap-2">
                      <RoundBtn tone="indigo" label="Download" onClick={() => download(`/api/admin/backups/${b.name}`, b.name).catch((e) => setError(e.message))}><Download size={14} /></RoundBtn>
                      <RoundBtn tone="pink" label="Restore this backup" onClick={() => restoreAsk(`the backup from ${b.created}`) && run(() => call(`/api/admin/restore/${b.name}?confirm=RESTORE`, 'POST'), restoreResult)}><RotateCcw size={14} /></RoundBtn>
                      <RoundBtn tone="red" label="Delete" onClick={() => window.confirm(`Delete ${b.name}?`) && run(() => call(`/api/admin/backups/${b.name}`, 'DELETE'), () => 'Backup deleted.')}><Trash2 size={14} /></RoundBtn>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}
