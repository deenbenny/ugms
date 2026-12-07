import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, X, List, Upload as UploadIcon } from 'lucide-react'
import { inputCls } from './ui'
import { uploadScan, call } from '../api'

/** Search-as-you-type picker. value: {id,label} (single) or [{id,label}] (multiple). */
export function SearchSelect({ value, onChange, fetcher, placeholder, multiple, disabled }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState([])
  const box = useRef(null)
  const input = useRef(null)
  useEffect(() => {
    if (!open) return
    let dead = false
    const t = setTimeout(() => fetcher(q).then((o) => !dead && setOpts(o)).catch(() => !dead && setOpts([])), 250)
    return () => { dead = true; clearTimeout(t) }
  }, [open, q, fetcher])
  useEffect(() => {
    const h = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const list = multiple ? value : value ? [value] : []
  const pick = (o) => {
    if (multiple) onChange(list.some((x) => x.id === o.id) ? list.filter((x) => x.id !== o.id) : [...list, o])
    else { onChange(o); setOpen(false) }
  }
  return (
    <div className="relative" ref={box}>
      <div className={`${inputCls} flex flex-wrap items-center gap-1.5 min-h-[46px] cursor-text ${disabled ? 'bg-slate-50' : ''}`} onClick={() => !disabled && input.current?.focus()}>
        {multiple && list.map((o) => (
          <span key={o.id} className="inline-flex items-center gap-1 bg-indigo-50 text-brand rounded px-2 py-0.5 text-xs">
            {o.label}<button type="button" aria-label={`Remove ${o.label}`} onClick={(e) => { e.stopPropagation(); pick(o) }}><X size={12} /></button>
          </span>
        ))}
        {/* One input in every state, so opening/closing never changes the field's height. */}
        <input ref={input} disabled={disabled} className="flex-1 min-w-[6rem] bg-transparent outline-none placeholder:text-slate-400" aria-label={placeholder}
          value={open ? q : multiple ? '' : value?.label || ''} onChange={(e) => setQ(e.target.value)} onFocus={() => { setQ(''); setOpen(true) }}
          placeholder={multiple && list.length ? '' : placeholder} />
        <ChevronDown size={14} className="text-slate-500 shrink-0" />
      </div>
      {open && (
        <ul role="listbox" className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg text-sm">
          {opts.length === 0 && <li className="px-4 py-2 text-slate-500">No results</li>}
          {opts.map((o) => (
            <li key={o.id} role="option" aria-selected={list.some((x) => x.id === o.id)} onMouseDown={(e) => { e.preventDefault(); pick(o) }}
              className={`px-4 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 ${list.some((x) => x.id === o.id) ? 'text-brand font-medium' : ''}`}>{o.label}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** File picker that uploads immediately and reports the stored file id. */
export function FileField({ file, onChange, label = 'Select File', accept = '.pdf,.png,.jpg,.jpeg' }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    setError(''); setBusy(true)
    try { onChange(await uploadScan(f)); setName(f.name) } catch (err) { setError(err.message) }
    setBusy(false)
  }
  return (
    <div>
      <label className={`inline-flex items-center gap-2 border border-slate-200 dark:border-slate-600 rounded px-4 py-2.5 text-sm font-medium cursor-pointer ${busy ? 'opacity-60' : ''}`}>
        <UploadIcon size={14} />{busy ? 'Uploading…' : label}
        <input type="file" accept={accept} className="sr-only" onChange={pick} disabled={busy} />
      </label>
      {file && <span className="ml-3 text-sm">{name || 'File attached'} <button type="button" className="text-red-500 ml-1" onClick={() => { onChange(''); setName('') }} aria-label="Remove file"><X size={12} className="inline" /></button></span>}
      {error && <p role="alert" className="text-sm text-red-600 mt-1">{error}</p>}
    </div>
  )
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-3 p-4 md:p-6 overflow-x-auto border-b border-slate-200 dark:border-slate-700">
      {tabs.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} className={`text-sm font-semibold rounded px-4 md:px-6 py-2.5 border whitespace-nowrap shrink-0 ${value === v ? 'bg-brand border-brand text-white' : 'border-slate-200 dark:border-slate-600 hover:border-brand'}`}>{l}</button>
      ))}
    </div>
  )
}

/** Full-page form card with a "back to list" button, as used by Donation, Deposit and Event. */
export function PageCard({ title, backTo, children }) {
  return (
    <section className="bg-white dark:bg-slate-800 rounded shadow-sm">
      <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200 dark:border-slate-700">
        <h1 className="font-semibold">{title}</h1>
        <Link to={backTo} title="Back to list" aria-label="Back to list" className="bg-indigo-50 text-brand rounded p-2"><List size={14} /></Link>
      </div>
      <div className="p-6">{children}</div>
    </section>
  )
}

export function useUsers() {
  const [u, setU] = useState([])
  useEffect(() => { call('/api/users/options').then(setU).catch(() => {}) }, [])
  return u
}
