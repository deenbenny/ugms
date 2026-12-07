import { useEffect, useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { call } from '../../api'
import { PageHeader, Panel, Field, inputCls, Select, Spinner, inr } from '../../components/ui'
import { Tabs } from '../../components/ui2'

const cell = (c, v) => (c.money ? inr(v) : v ?? '')
// Spreadsheet apps run text starting with = + - @ as formulas; prefix those so exported data stays inert.
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"` }
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function exportCsv(title, data) {
  const lines = [data.columns.map((c) => csvCell(c.label)).join(','), ...data.rows.map((r) => data.columns.map((c) => csvCell(r[c.key])).join(','))]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }))
  a.download = `${title.replace(/\W+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function printTable(title, data) {
  const w = window.open('', '_blank'); if (!w) return
  w.document.write(`<!doctype html><title>${esc(title)}</title><style>body{font:13px sans-serif;padding:16px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}th{background:#f1f5f9}</style>
    <h2>${esc(title)}</h2><table><thead><tr>${data.columns.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${data.rows.map((r) => `<tr>${data.columns.map((c) => `<td>${esc(cell(c, r[c.key]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`)
  w.document.close(); w.focus(); w.print()
}

/**
 * Generic report page. filters: [{ key, label, type: 'date'|'number'|'select', options (key of /reports/options or array), required, tabs }]
 */
export default function ReportPage({ title, desc, endpoint, tabs, filters }) {
  const [tab, setTab] = useState(tabs?.[0]?.[0] || '')
  const [v, setV] = useState({})
  const [opts, setOpts] = useState({})
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  useEffect(() => { call('/api/reports/options').then(setOpts).catch(() => {}) }, [])
  useEffect(() => { setData(null); setError('') }, [tab])

  const shown = filters.filter((f) => !f.tabs || f.tabs.includes(tab))
  const generate = async (e) => {
    e.preventDefault(); setError('')
    const missing = shown.find((f) => f.required && !v[f.key])
    if (missing) return setError(`${missing.label.replace(':', '')} is required.`)
    const p = new URLSearchParams(); if (tab) p.set('tab', tab)
    shown.forEach((f) => v[f.key] && p.set(f.key, v[f.key]))
    setBusy(true)
    try { setData(await call(`/api/reports/${endpoint}?${p}`)); setPage(1) } catch (err) { setError(err.message); setData(null) } finally { setBusy(false) }
  }
  const optList = (f) => {
    const o = Array.isArray(f.options) ? f.options : opts[f.options] || []
    return o.map((x) => (typeof x === 'string' ? x : { value: String(x.id), label: x.name }))
  }
  const pages = data ? Math.max(1, Math.ceil(data.rows.length / size)) : 1
  const th = 'px-4 py-3 text-xs font-semibold uppercase text-left tracking-wide'
  return (
    <>
      <PageHeader title={title} desc={desc} crumb="Report" />
      <Panel className="!p-0">
        {tabs && <Tabs tabs={tabs} value={tab} onChange={setTab} />}
        <form onSubmit={generate} noValidate className="p-6">
          <div className="grid md:grid-cols-3 gap-x-6">
            {shown.map((f) => (
              <Field key={f.key} label={f.label} required={f.required}>
                {f.type === 'select'
                  ? <Select value={v[f.key] || ''} onChange={(x) => setV((s) => ({ ...s, [f.key]: x }))} options={optList(f)} placeholder="--All--" />
                  : <input type={f.type} min={f.type === 'number' ? 0 : undefined} className={inputCls} value={v[f.key] || ''} aria-label={f.label} onChange={(e) => setV((s) => ({ ...s, [f.key]: e.target.value }))} />}
              </Field>
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
          <button type="submit" disabled={busy} className="bg-brand hover:bg-brand-dark disabled:opacity-60 text-white text-sm font-semibold rounded px-5 py-2.5">{busy ? 'Generating…' : 'Generate Report'}</button>
        </form>
      </Panel>

      {busy && !data && <Spinner />}
      {data && (
        <Panel>
          <div className="flex flex-wrap gap-4 mb-5">
            {data.summary.map((s) => (
              <div key={s.label} className="border border-slate-200 dark:border-slate-700 rounded px-5 py-3 min-w-[10rem]">
                <p className="text-xs text-slate-500 uppercase">{s.label}</p>
                <p className="text-xl font-semibold mt-1">{s.money ? inr(s.value) : s.value}</p>
              </div>
            ))}
            <div className="ml-auto flex items-start gap-2">
              <button onClick={() => exportCsv(title, data)} title="Download CSV" aria-label="Download CSV" className="border border-slate-200 dark:border-slate-600 rounded p-2.5"><Download size={16} /></button>
              <button onClick={() => printTable(title, data)} title="Print" aria-label="Print" className="border border-slate-200 dark:border-slate-600 rounded p-2.5"><Printer size={16} /></button>
            </div>
          </div>
          {data.truncated && <p className="text-sm text-amber-600 mb-3">Showing the first 5,000 rows. Narrow the filters to see everything.</p>}
          <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/40"><tr><th className={th}>S.No</th>{data.columns.map((c) => <th key={c.key} className={`${th} ${c.money ? 'text-right' : ''}`}>{c.label}</th>)}</tr></thead>
              <tbody>
                {data.rows.length === 0 && <tr><td colSpan={data.columns.length + 1} className="text-center py-8 text-slate-500">No records found</td></tr>}
                {data.rows.slice((page - 1) * size, page * size).map((r, i) => (
                  <tr key={i} className="border-t border-slate-200 dark:border-slate-700 h-12">
                    <td className="px-4">{(page - 1) * size + i + 1}</td>
                    {data.columns.map((c) => <td key={c.key} className={`px-4 ${c.money ? 'text-right' : ''}`}>{cell(c, r[c.key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-5 text-sm">
            <span>Total No of rows : {data.rows.length}</span>
            <label className="flex items-center gap-3">Items per page
              <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1) }} className="border-b-2 border-brand bg-transparent px-1 py-1 focus:outline-none">{[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select>
            </label>
            <div className="flex items-center gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1 disabled:text-slate-300">Previous</button>
              <span>{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="px-3 py-1 disabled:text-slate-300">Next</button>
            </div>
          </div>
        </Panel>
      )}
    </>
  )
}
