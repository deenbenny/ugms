import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X, User, Users, Building2, FileText } from 'lucide-react'
import { call } from '../api'

const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`
const enc = encodeURIComponent

// One search box in the top bar: donors, families, organizations and receipts. Press "/" to jump to it.
export default function GlobalSearch() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [open, setOpen] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [err, setErr] = useState('')
  const box = useRef(null)
  const input = useRef(null)

  useEffect(() => {
    const text = q.trim()
    if (text.length < 2) { setRes(null); setErr(''); return }
    let dead = false
    const t = setTimeout(() => call(`/api/search?q=${enc(text)}`).then((d) => { if (!dead) { setRes(d); setErr('') } }).catch((e) => !dead && setErr(e.message)), 250)
    return () => { dead = true; clearTimeout(t) }
  }, [q])
  useEffect(() => {
    const h = (e) => { if (box.current && !box.current.contains(e.target)) { setOpen(false); setMobile(false) } }
    const k = (e) => {
      if (e.key === 'Escape') { setOpen(false); setMobile(false) }
      const tag = (e.target.tagName || '').toLowerCase()
      if (e.key === '/' && !['input', 'textarea', 'select'].includes(tag) && !e.target.isContentEditable) { e.preventDefault(); setMobile(true); setOpen(true); setTimeout(() => input.current?.focus(), 0) }
    }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [])

  const go = (path, field, value) => { setOpen(false); setMobile(false); setQ(''); setRes(null); nav(`${path}?field=${field}&q=${enc(value)}`) }
  const groups = res ? [
    ['Members', User, res.members, (m) => go('/donor/member', 'number', m.donor_number || m.name), (m) => m.name, (m) => [m.donor_number, m.contact, m.family].filter(Boolean).join(' · ')],
    ['Families', Users, res.families, (f) => go('/donor/family', 'number', f.family_number || f.name), (f) => f.name, (f) => [f.family_number, f.contact, f.region].filter(Boolean).join(' · ')],
    ['Organizations', Building2, res.organizations, (o) => go('/donor/organization', 'number', o.donor_number || o.name), (o) => o.name, (o) => [o.donor_number, o.contact].filter(Boolean).join(' · ')],
    ['Receipts', FileText, res.donations, (d) => go('/receipt/donation', 'receipt', d.receipt_number), (d) => d.receipt_number, (d) => [d.donor, inr(d.amount), d.donation_date, d.status].filter(Boolean).join(' · ')],
  ].filter((g) => g[2].length) : []

  return (
    <div ref={box} className={mobile ? 'fixed inset-x-0 top-0 h-[70px] z-40 bg-[#3d0f38] px-3 flex items-center' : 'relative'}>
      {!mobile && <button onClick={() => { setMobile(true); setOpen(true); setTimeout(() => input.current?.focus(), 0) }} aria-label="Search" className="2xl:hidden hover:text-white"><Search size={18} /></button>}
      <div className={`${mobile ? 'flex w-full' : 'hidden 2xl:flex'} items-center gap-2 bg-white/15 focus-within:bg-white/25 transition duration-200 rounded-full px-3 h-9 2xl:w-56 2xl:focus-within:w-72 2xl:transition-all text-white`}>
        <Search size={15} className="shrink-0 text-pink-200" />
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} placeholder="Search donors, receipts…  ( / )" aria-label="Search donors and receipts"
          className="bg-transparent outline-none text-sm w-full placeholder:text-pink-200/70 font-sans" />
        {(q || mobile) && <button onClick={() => { setQ(''); setRes(null); if (mobile) setMobile(false) }} aria-label="Clear search" className="text-pink-200 hover:text-white"><X size={15} /></button>}
      </div>
      {open && q.trim().length >= 2 && (
        <div role="listbox" className={`${mobile ? 'fixed inset-x-2 top-[62px]' : 'absolute right-0 mt-3 w-[26rem] max-w-[92vw]'} max-h-[70vh] overflow-auto bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded shadow-lg z-50 text-sm`}>
          {err && <p role="alert" className="px-4 py-3 text-red-600">{err}</p>}
          {!err && !res && <p className="px-4 py-3 text-slate-500">Searching…</p>}
          {res && !groups.length && <p className="px-4 py-3 text-slate-500">Nothing found for “{q.trim()}”.</p>}
          {groups.map(([title, Icon, rows, pick, label, sub]) => (
            <div key={title} className="py-1">
              <p className="px-4 pt-2 pb-1 text-xs uppercase tracking-wide text-slate-400">{title}</p>
              {rows.map((x) => (
                <button key={`${title}${x.id}`} role="option" onClick={() => pick(x)} className="w-full text-left px-4 py-2 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-700">
                  <Icon size={15} className="mt-0.5 text-brand shrink-0" />
                  <span className="min-w-0"><span className="block font-medium truncate">{label(x)}</span><span className="block text-xs text-slate-500 truncate">{sub(x)}</span></span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
