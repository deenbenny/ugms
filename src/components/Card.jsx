import { useState } from 'react'
export function Card({ title, children }) {
  return (
    <section className="bg-white dark:bg-slate-800 rounded shadow-sm mb-6">
      <h3 className="px-4 py-3.5 font-semibold border-b border-slate-200 dark:border-slate-700">{title}</h3>
      <div className="p-3 md:p-6">{children}</div>
    </section>
  )
}
export const Empty = ({ children }) => <p className="text-center text-sm py-2">{children}</p>

export function Table({ columns, rows, footer, pager }) {
  const [size, setSize] = useState(5)
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const cur = Math.min(page, pages)
  const shown = pager ? rows.slice((cur - 1) * size, cur * size) : rows
  return (
    <>
      <div className="border border-slate-200 dark:border-slate-700 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-700/40">
            <tr className="bg-gradient-to-r from-[#3d0f38] to-[#6a1b61] dark:from-slate-700 dark:to-slate-700 text-white">{columns.map((c, i) => <th key={i} className={`px-3 py-2.5 text-xs font-bold font-menu uppercase tracking-wider ${i && !pager ? 'text-right' : 'text-left'}`}>{c}</th>)}</tr>
          </thead>
          <tbody className="font-rows">
            {shown.length === 0 && <tr><td colSpan={columns.length} className="text-center py-6 text-slate-500">No records found</td></tr>}
            {shown.map((r, i) => <tr key={i} className="border-t border-slate-200 dark:border-slate-700">{r.map((c, j) => <td key={j} className={`px-3 py-2 ${j && !pager ? 'text-right' : ''}`}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      {footer && <p className="text-sm mt-5">{footer}</p>}
      {pager && (
        <div className="flex items-center justify-between mt-5 text-sm">
          <label className="flex items-center gap-2">Items per page
            <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1) }} className="border-b-2 border-brand bg-transparent px-1">{[5, 10, 25].map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          <div className="flex items-center gap-4">
            <button disabled={cur <= 1} onClick={() => setPage(cur - 1)} className="disabled:text-slate-300">Previous</button>
            <span className="bg-brand text-white rounded px-3 py-1.5">{cur}</span>
            <button disabled={cur >= pages} onClick={() => setPage(cur + 1)} className="disabled:text-slate-300">Next</button>
          </div>
        </div>
      )}
    </>
  )
}

/** Horizontal bars: rows of {name, amount, count}. */
export function Bars({ rows }) {
  const max = Math.max(...rows.map((r) => r.amount), 1)
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[7rem_1fr_6.5rem] md:grid-cols-[13rem_1fr_9rem] items-center gap-4 text-sm">
          <span className="break-words min-w-0" title={r.name}>{r.label || (r.name.includes('_LL_') ? r.name.split('_LL_').slice(1).join('_LL_') : r.name)}</span>
          <div className="h-3 rounded bg-slate-100 dark:bg-slate-700"><div className="h-3 rounded bg-brand" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} /></div>
          <span className="text-right font-medium">₹{r.amount.toLocaleString('en-IN')} <span className="text-slate-400 font-normal">({r.count})</span></span>
        </li>
      ))}
    </ul>
  )
}
