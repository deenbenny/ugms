import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Check, Search, ChevronDown, Plus, ListFilter, AlignRight, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'

export function PageHeader({ title, crumb }) {
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between mb-5">
      <div>
        <h1 className="text-2xl font-medium">{title}</h1>
              </div>
      <div className="flex items-center gap-3 text-sm pt-2">
        <Link to="/dashboard" className="text-brand font-medium">{crumb}</Link>
        <span className="text-slate-300">»</span>
        <span className="text-slate-600 dark:text-slate-300">{title}</span>
      </div>
    </div>
  )
}

export const Panel = ({ children, className = '' }) => (
  <div className={`bg-white dark:bg-slate-800 rounded shadow-sm p-4 md:p-6 mb-6 ${className}`}>{children}</div>
)

export const Spinner = () => <div className="flex justify-center py-4"><div className="w-6 h-6 rounded-full border-2 border-brand border-t-transparent animate-spin" /></div>

export function Modal({ title, onClose, wide, children }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 overflow-y-auto" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`bg-white dark:bg-slate-800 rounded shadow-xl mx-auto mt-12 mb-12 w-full ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-200 dark:border-slate-700">
          <h3 className="font-semibold text-sm">{title}</h3>
          <button onClick={onClose} aria-label="Close modal" className="text-slate-500 hover:text-slate-800"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

// Live feedback while typing: `valid` is undefined (nothing to say), true (shows a checkmark) or a message (red border and message, shown once the user has left the field).
export const checks = {
  mobile: (v) => (!v ? undefined : /^\d{10}$/.test(v) ? true : `Enter all 10 digits (${v.length}/10)`),
  email: (v) => (!v ? undefined : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? true : 'Enter a valid email address'),
  pan: (v) => (!v ? undefined : /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v) ? true : 'Format: ABCDE1234F'),
  aadhar: (v) => (!v ? undefined : /^\d{12}$/.test(v) ? true : `Enter all 12 digits (${v.length}/12)`),
  name: (v) => (!v ? undefined : v.trim().length >= 2 ? true : 'Enter at least 2 characters'),
}
export function Field({ label, required, children, className = '', valid }) {
  const [touched, setTouched] = useState(false)
  const bad = touched && typeof valid === 'string'
  return (
    <div className={`mb-4 ${className}`}>
      {label && <label className="block text-sm font-medium mb-2">{label}{required && <span className="text-red-500">*</span>}</label>}
      <div className="ugms-field relative" data-state={bad ? 'invalid' : valid === true ? 'valid' : undefined} onBlurCapture={() => setTouched(true)}>
        {children}
        {valid === true && <Check size={16} strokeWidth={3} className="ugms-tick absolute right-3 top-3.5 text-emerald-600 pointer-events-none" aria-hidden="true" />}
      </div>
      {bad && <p aria-live="polite" className="ugms-msg text-xs text-red-600 mt-1">{valid}</p>}
    </div>
  )
}

export const inputCls = 'w-full border border-slate-200 dark:border-slate-600 dark:bg-slate-900 rounded px-4 py-3 text-sm placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition-[border-color,box-shadow] duration-200 ease-out'

export function Select({ value, onChange, options, placeholder, className = '', disabled }) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  return (
    <div className={`relative ${className}`}>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${inputCls} appearance-none pr-10 disabled:bg-slate-50 dark:disabled:bg-slate-700/40 ${value ? '' : 'text-slate-400'}`}>
        <option value="">{placeholder}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
    </div>
  )
}

export function PhoneField({ contact, noMobile, onContact, onNoMobile, noMobileContact = '' }) {
  return (
    <>
      <Field label="Contact:" required valid={noMobile ? undefined : checks.mobile(contact)}>
        <div className="flex gap-2">
          <input className={`${inputCls} !w-24 shrink-0`} value="+91" readOnly aria-label="Country code" />
          <input className={`${inputCls} disabled:bg-slate-50`} inputMode="numeric" maxLength={10} placeholder="Enter Contact Number" value={noMobile ? noMobileContact : contact} disabled={noMobile}
            onChange={(e) => onContact(e.target.value.replace(/\D/g, ''))} />
        </div>
      </Field>
      <label className="flex items-center gap-3 text-sm mb-4">
        <input type="checkbox" checked={noMobile} onChange={(e) => onNoMobile(e.target.checked)} />Select This Box If Donor Doesn't Have Mobile Number
      </label>
    </>
  )
}

export function CommunicateField({ value, onChange }) {
  return (
    <div className="mb-2">
      <p className="font-semibold mb-3">Do you want to communicate with this Member?</p>
      <div className="grid grid-cols-2 gap-2">
        {[['Yes', true], ['No', false]].map(([l, v]) => (
          <label key={l} className="flex items-center gap-3 border border-slate-200 dark:border-slate-600 rounded px-4 py-4 text-sm cursor-pointer">
            <input type="radio" name="communicate" checked={value === v} onChange={() => onChange(v)} />{l}
          </label>
        ))}
      </div>
    </div>
  )
}

export function FormFooter({ error, saving, onClose, saveLabel = 'Save' }) {
  return (
    <>
      {error && <p role="alert" className="text-sm text-red-600 px-4 pb-3">{error}</p>}
      <div className="flex justify-center gap-2 px-4 py-4 border-t border-slate-200 dark:border-slate-700">
        <button type="submit" disabled={saving} className="bg-brand hover:bg-brand-dark transition duration-200 ease-out active:scale-[0.98] disabled:opacity-60 text-white text-sm font-semibold rounded px-4 py-2.5">{saving ? 'Saving…' : saveLabel}</button>
        <button type="button" onClick={onClose} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-4 py-2.5">Close</button>
      </div>
    </>
  )
}

function Pagination({ page, pages, onPage }) {
  const start = Math.max(1, Math.min(page - 2, pages - 4))
  const nums = Array.from({ length: Math.min(5, pages) }, (_, i) => start + i)
  const btn = 'min-w-[2.25rem] h-9 px-2 rounded text-sm'
  return (
    <nav className="flex items-center gap-2" aria-label="Pagination">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${btn} px-3 ${page <= 1 ? 'text-slate-300' : 'text-slate-700 dark:text-slate-200'}`}>Previous</button>
      {nums.map((n) => <button key={n} onClick={() => onPage(n)} className={`${btn} ${n === page ? 'bg-brand text-white' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>{n}</button>)}
      {start + nums.length - 1 < pages && <span className="px-1">…</span>}
      <button disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${btn} px-3 ${page >= pages ? 'text-slate-300' : 'font-medium'}`}>Next</button>
    </nav>
  )
}

/** Shared list page: search bar, optional filter/column toggle, table, pagination. */
export function ListPage({ title, crumb = 'Donor', searchOptions, placeholder, toolbarExtra, rowClass, columnChooser, addLabel, columns, rows, total, loading, error, page, size, onPage, onSize, field, onField, q, onQ, sort, dir, onSort, actions, onAdd, columnFilters, onColumnFilter, onFilter, filterActive }) {
  const [colsOpen, setColsOpen] = useState(false)
  const [visible, setVisible] = useState(() => new Set(columns.filter((c) => c.default !== false).map((c) => c.key)))
  const menu = useRef(null)
  useEffect(() => {
    const h = (e) => menu.current && !menu.current.contains(e.target) && setColsOpen(false)
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  const shown = columns.filter((c) => visible.has(c.key))
  const pages = Math.max(1, Math.ceil(total / size))
  const th = 'px-4 py-3.5 text-[13px] font-bold font-menu uppercase text-left tracking-wider'

  return (
    <>
      <PageHeader title={title} crumb={crumb} />
      <Panel className="!py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onColumnFilter ? <div /> : <div className="flex border border-slate-200 dark:border-slate-600 rounded w-full max-w-[512px]">
            <select value={field} onChange={(e) => onField(e.target.value)} aria-label="Search by" className="w-40 px-3 py-3 text-sm bg-transparent border-r border-slate-200 dark:border-slate-600 focus:outline-none">
              {searchOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <div className="relative flex-1">
              <input value={q} onChange={(e) => onQ(e.target.value)} placeholder={placeholder || `Search by ${searchOptions.find(([v]) => v === field)?.[1]}`} className="w-full h-full px-4 text-sm bg-transparent focus:outline-none" />
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
          </div>}
          {toolbarExtra}
          <div className="flex items-center gap-2 ml-auto">
            {onFilter && <button onClick={onFilter} className={`flex items-center gap-2 text-sm rounded px-3 py-2.5 ${filterActive ? 'bg-brand text-white' : 'bg-indigo-100 text-brand'}`}>Filter<ChevronDown size={12} /></button>}
            {addLabel && <button onClick={onAdd} className="flex items-center gap-2 bg-brand hover:bg-brand-dark text-white text-sm font-semibold rounded px-4 py-2.5"><Plus size={16} />{addLabel}</button>}
            {(columnChooser ?? columns.length > 4) && (
              <div className="relative" ref={menu}>
                <button onClick={() => setColsOpen(!colsOpen)} aria-label="Choose columns" className="border border-slate-200 dark:border-slate-600 rounded p-2.5"><AlignRight size={16} /></button>
                {colsOpen && (
                  <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-800 shadow-lg border border-slate-200 dark:border-slate-700 rounded z-20 py-2 max-h-80 overflow-y-auto">
                    {columns.map((c) => (
                      <label key={c.key} className="flex items-center gap-3 px-4 py-1.5 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700">
                        <input type="checkbox" checked={visible.has(c.key)} onChange={() => { if (visible.has(c.key)) onColumnFilter?.(c.key, ''); setVisible((v) => { const n = new Set(v); n.has(c.key) ? n.delete(c.key) : n.add(c.key); return n }) }} />{c.label}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </Panel>

      <Panel>
        {error ? <p role="alert" className="text-center text-sm text-red-600 py-4">{error}</p> : loading && !rows.length ? <Spinner /> : (
          <>
            <div className={`border border-slate-200 dark:border-slate-700 overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-700/40">
                  <tr className="bg-gradient-to-r from-[#3d0f38] to-[#6a1b61] dark:from-slate-700 dark:to-slate-700 text-white">
                    <th className={th}>S.No</th>
                    {shown.map((c) => (
                      <th key={c.key} className={th} aria-sort={onSort && sort === c.key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                        {onSort ? (
                          <button type="button" onClick={() => onSort(c.key)} title={`Sort by ${c.label}`} className="inline-flex items-center gap-1 uppercase font-bold tracking-wider hover:text-brand-accent">
                            {c.label}
                            {sort === c.key ? (dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : <ArrowUpDown size={12} className="opacity-60" />}
                          </button>
                        ) : c.label}
                      </th>
                    ))}
                    <th className={`${th} text-right`}>Action</th>
                  </tr>
                  {onColumnFilter && (
                    <tr className="border-t border-slate-200 dark:border-slate-700">
                      <th className="px-2 py-2" />
                      {shown.map((c) => (
                        <th key={c.key} className="px-2 py-2 font-normal">
                          <input value={columnFilters?.[c.key] || ''} onChange={(e) => onColumnFilter(c.key, e.target.value)} placeholder="Filter" aria-label={`Filter ${c.label}`}
                            className="w-full min-w-[7rem] border border-slate-200 dark:border-slate-600 rounded px-2 py-1.5 text-sm bg-transparent focus:outline-none focus:border-brand" />
                        </th>
                      ))}
                      <th className="px-2 py-2" />
                    </tr>
                  )}
                </thead>
                <tbody className="font-rows">
                  {rows.length === 0 && <tr><td colSpan={shown.length + 2} className="text-center py-8 text-slate-500">No records found</td></tr>}
                  {rows.map((row, i) => (
                    <tr key={row.id} className={`border-t border-slate-200 dark:border-slate-700 h-[73px] ${rowClass ? rowClass(row) : ''}`}>
                      <td className="px-4">{(page - 1) * size + i + 1}</td>
                      {shown.map((c) => <td key={c.key} className={`px-4 font-medium ${c.key === 'contact' ? 'whitespace-nowrap' : ''}`}>{c.render ? c.render(row) : row[c.key]}</td>)}
                      <td className="px-4"><div className="flex justify-end gap-2">{actions(row)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm mt-5">Total No of rows : {total}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 mt-5 text-sm">
              <label className="flex items-center gap-3">Items per page
                <select value={size} onChange={(e) => onSize(Number(e.target.value))} className="border-b-2 border-brand bg-transparent px-1 py-1 focus:outline-none">
                  {[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
              <Pagination page={page} pages={pages} onPage={onPage} />
            </div>
          </>
        )}
      </Panel>
    </>
  )
}

export const RoundBtn = ({ tone, label, onClick, children }) => {
  const tones = { pink: 'bg-pink-50 text-pink-500', indigo: 'bg-indigo-50 text-brand', green: 'bg-emerald-50 text-emerald-500', red: 'bg-red-50 text-red-500', slate: 'bg-slate-100 text-slate-500' }
  return <button title={label} aria-label={label} onClick={onClick} className={`w-8 h-8 rounded-full flex items-center justify-center ${tones[tone]}`}>{children}</button>
}

export const fmtDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '')
export const fmtDash = (iso) => (iso ? iso.split('-').reverse().join('-') : '')
export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
