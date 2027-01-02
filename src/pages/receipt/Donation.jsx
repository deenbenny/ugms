import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Check, X, Ban, Ellipsis, Share2, Mail, Download, UserCog } from 'lucide-react'
import { receiptBlob } from '../../receiptImage'
import { call, openFile } from '../../api'
import { useList, useCanDelete, useCanApprove, useLookups } from '../../hooks'
import { ListPage, RoundBtn, Modal, Field, inputCls, Select, FormFooter, fmtDash, inr } from '../../components/ui'
import { useUsers } from '../../components/ui2'

// The incharge (or the founder) picks one of the incharge's own lay leaders for a donation.
function LayLeaderModal({ row, onClose, onSaved }) {
  const { donationIncharges = [] } = useLookups()
  const [ll, setLl] = useState(row.lay_leader || '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const mine = donationIncharges.filter((o) => o.startsWith(`${row.incharge}_LL_`)).map((o) => o.slice(`${row.incharge}_LL_`.length))
  const submit = async (e) => {
    e.preventDefault(); setError(''); setSaving(true)
    try { await call(`/api/donations/${row.id}/lay-leader`, 'PATCH', { lay_leader: ll }); onSaved() } catch (err) { setError(err.message); setSaving(false) }
  }
  return (
    <Modal title={`Lay Leader - ${row.receipt_number}`} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="p-4">
          <Field label="Incharge:"><input className={inputCls} value={row.incharge} disabled readOnly /></Field>
          <Field label="Lay Leader:"><Select value={ll} onChange={setLl} options={[{ value: '', label: '— None —' }, ...mine]} placeholder="Select Lay Leader" /></Field>
        </div>
        <FormFooter error={error} saving={saving} onClose={onClose} />
      </form>
    </Modal>
  )
}

export function FilterModal({ title, statusLabel, value, onApply, onClose, statuses = ['Pending', 'Approved'] }) {
  const users = useUsers()
  const [v, setV] = useState(value)
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onApply(v) }}>
        <div className="p-4 grid grid-cols-2 gap-3">
          <Field label="From Date:"><input type="date" className={inputCls} value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></Field>
          <Field label="To Date:"><input type="date" className={inputCls} value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></Field>
          <Field label={statusLabel}>
            <select className={inputCls} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}><option value="">All</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
          </Field>
          <Field label="User:">
            <select className={inputCls} value={v.user} onChange={(e) => setV({ ...v, user: e.target.value })}><option value="">Select User</option>{users.map((u) => <option key={u}>{u}</option>)}</select>
          </Field>
        </div>
        <div className="flex justify-center gap-2 px-4 py-4 border-t border-slate-200 dark:border-slate-700">
          <button type="submit" className="bg-brand text-white text-sm font-semibold rounded px-4 py-2.5">Apply</button>
          <button type="button" onClick={() => setV({ from: '', to: '', status: '', user: '' })} className="border border-slate-200 dark:border-slate-600 text-sm rounded px-4 py-2.5">Reset</button>
          <button type="button" onClick={onClose} className="border border-slate-200 dark:border-slate-600 text-sm font-medium rounded px-4 py-2.5">Close</button>
        </div>
      </form>
    </Modal>
  )
}

export const StatusPill = ({ status }) => (
  <span className={`text-xs font-semibold rounded px-2 py-1 ${status === 'Approved' ? 'bg-emerald-50 text-emerald-600' : status === 'Rejected' ? 'bg-red-50 text-red-600' : status === 'Disabled' ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-600'}`}>{status}</span>
)

export function ShareBar({ d, setErr }) {
  const [busy, setBusy] = useState(false)
  const name = `Receipt-${d.receipt_number}.jpg`
  const text = `UGMS receipt ${d.receipt_number} – ${inr(d.amount)} received from ${d.received_from || d.donor_name} on ${fmtDash(d.donation_date)}. Thank you for your support!`
  const digits = String(d.donor_contact || '').replace(/\D/g, '')
  const wa = digits.length === 10 ? `91${digits}` : digits.length >= 11 && digits.length <= 15 ? digits : '' // the donor's own chat when the number is known
  const run = (fn) => async () => {
    setErr(''); setBusy(true)
    try { await fn(new File([await receiptBlob(d)], name, { type: 'image/jpeg' })) } catch (e) { if (e.name !== 'AbortError') setErr(e.message) } finally { setBusy(false) }
  }
  const save = (f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const canShare = (f) => navigator.canShare && navigator.canShare({ files: [f] })
  // Phones: native share sheet (WhatsApp, Gmail…) with the image attached. Desktop: save the image, then open the chat/mail draft to attach it.
  const send = (open) => run(async (f) => {
    if (canShare(f)) return navigator.share({ files: [f], title: 'UGMS Receipt', text })
    save(f); window.open(open, '_blank', 'noopener')
  })
  const btn = 'inline-flex items-center gap-1.5 border border-slate-200 dark:border-slate-600 rounded px-3 py-2 text-sm font-medium disabled:opacity-50'
  return (
    <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-700">
      <p className="text-slate-500 mb-2">Share receipt</p>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={`${btn} text-emerald-600`} onClick={send(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`)}><Share2 size={15} />WhatsApp</button>
        <button disabled={busy} className={`${btn} text-brand`} onClick={send(`mailto:?subject=${encodeURIComponent('UGMS Receipt ' + d.receipt_number)}&body=${encodeURIComponent(text)}`)}><Mail size={15} />Email</button>
        <button disabled={busy} className={btn} onClick={run(async (f) => save(f))}><Download size={15} />Download</button>
      </div>
      <p className="text-xs text-slate-400 mt-2">On a computer the image is downloaded first — attach it in WhatsApp or the email.</p>
    </div>
  )
}

function Details({ id, onClose }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { call(`/api/donations/${id}`).then(setD).catch((e) => setErr(e.message)) }, [id])
  const items = d && [['Receipt Number', d.receipt_number], ['Donation Date', fmtDash(d.donation_date)], ['Donor', `${d.donor_name} (${d.source})`], ['Region', d.region], ['Incharge', d.incharge], ['Lay Leader', d.lay_leader], ['Payment Type', d.payment_type], ['Reference No', d.reference_no], ['Cheque/DD Date', fmtDash(d.cheque_date)], ['User', d.user_name || d.created_by], ['Status', d.status], ['Notes', d.notes]]
  return (
    <Modal title="Donation Details" onClose={onClose}>
      <div className="p-4 text-sm">
        {err && <p role="alert" className="text-red-600">{err}</p>}
        {!d && !err && <p>Loading…</p>}
        {d && (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{items.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium break-words">{v || '—'}</dd></div>)}</dl>
            <table className="w-full mt-5 border border-slate-200 dark:border-slate-700">
              <thead className="bg-slate-50 dark:bg-slate-700/40 text-xs uppercase"><tr><th className="text-left px-3 py-2">Program</th><th className="text-left px-3 py-2">Sub Program</th><th className="text-right px-3 py-2">Amount</th></tr></thead>
              <tbody>
                {d.lines.map((l) => <tr key={l.sub_program_id} className="border-t border-slate-200 dark:border-slate-700"><td className="px-3 py-2">{l.program}</td><td className="px-3 py-2">{l.sub_program}</td><td className="px-3 py-2 text-right">{inr(l.amount)}</td></tr>)}
                <tr className="border-t border-slate-200 dark:border-slate-700 font-semibold"><td colSpan={2} className="px-3 py-2">Total</td><td className="px-3 py-2 text-right">{inr(d.amount)}</td></tr>
              </tbody>
            </table>
            <ShareBar d={d} setErr={setErr} />
            {d.scan_file && <button className="text-brand font-medium mt-4" onClick={() => openFile(`/api/uploads/${d.scan_file}`).catch((e) => setErr(e.message))}>View scanned receipt</button>}
          </>
        )}
      </div>
    </Modal>
  )
}

function MoreMenu({ row, onDelete, onView, canDelete }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  return (
    <div className="relative" ref={ref}>
      <RoundBtn tone="indigo" label="More" onClick={() => setOpen(!open)}><Ellipsis size={14} /></RoundBtn>
      {open && (
        <div className="absolute right-0 mt-1 w-40 bg-white dark:bg-slate-800 shadow-lg border border-slate-200 dark:border-slate-700 rounded z-20 py-1 text-sm">
          <button className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700" onClick={() => { setOpen(false); onView() }}>View details</button>
          {canDelete && row.status === 'Pending' && <button className="w-full text-left px-4 py-2 text-red-600 hover:bg-slate-50 dark:hover:bg-slate-700" onClick={() => { setOpen(false); onDelete() }}>Delete</button>}
        </div>
      )}
    </div>
  )
}

export default function Donation() {
  const founder = useCanDelete()
  const approver = useCanApprove()
  const { scope } = useLookups()
  const [leaderRow, setLeaderRow] = useState(null)
  const nav = useNavigate()
  const [filter, setFilter] = useState({ from: '', to: '', status: '', user: '' })
  const [showFilter, setShowFilter] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [error, setError] = useState('')
  const active = Object.fromEntries(Object.entries(filter).filter(([, v]) => v))
  const list = useList('/api/donations', 'receipt', active)
  const act = async (fn) => { setError(''); try { await fn(); list.reload() } catch (e) { setError(e.message) } }
  return (
    <>
      <ListPage {...list} columnFilters={list.filters} onColumnFilter={list.setColumnFilter} error={list.error || error} onField={list.setField} onQ={list.setQ} onPage={list.setPage} onSize={list.setSize} onSort={list.setSort}
        crumb="Receipt" title="Donation" addLabel="Add Donation" onAdd={() => nav('/receipt/donation/add')}
        onFilter={() => setShowFilter(true)} filterActive={Object.keys(active).length > 0} placeholder={`Search by ${list.field === 'receipt' ? 'receipt number' : list.field}`}
        searchOptions={[['receipt', 'Receipt Number'], ['donor', 'Donor'], ['organization', 'Organization']]}
        columns={[
          { key: 'receipt_number', label: 'Rec No', render: (r) => <button className="text-brand" onClick={() => setViewing(r.id)}>{r.receipt_number}</button> },
          { key: 'donation_date', label: 'Donation Date', render: (r) => fmtDash(r.donation_date) },
          { key: 'donor_name', label: 'Donor' },
          { key: 'sub_programs', label: 'Sub Program' },
          { key: 'payment_type', label: 'Payment Type' },
          { key: 'cheque_date', label: 'Cheque/DD Date', render: (r) => fmtDash(r.cheque_date) },
          { key: 'created_by', label: 'User', render: (r) => r.user_name || r.created_by },
          { key: 'lay_leader', label: 'Lay Leader' },
          { key: 'amount', label: 'Amount', render: (r) => inr(r.amount) },
          { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
          { key: 'region', label: 'Region', default: false },
          { key: 'notes', label: 'Notes', default: false },
          { key: 'incharge', label: 'Incharge', default: false },
          { key: 'reference_no', label: 'Cheque/DD No', default: false },
        ]}
        actions={(row) => (
          <>
            {founder && <RoundBtn tone="indigo" label="Edit" onClick={() => row.status === 'Pending' && nav(`/receipt/donation/${row.id}/edit`)}><Pencil size={14} className={row.status === 'Pending' ? '' : 'opacity-40'} /></RoundBtn>}
            {approver && <RoundBtn tone="green" label="Approve" onClick={() => ['Pending', 'Disabled'].includes(row.status) && window.confirm(`Approve receipt ${row.receipt_number}?`) && act(() => call(`/api/donations/${row.id}/approve`, 'PATCH'))}><Check size={14} className={['Pending', 'Disabled'].includes(row.status) ? '' : 'opacity-40'} /></RoundBtn>}
            {approver && <RoundBtn tone="red" label="Reject" onClick={() => row.status === 'Pending' && window.confirm(`Reject receipt ${row.receipt_number}?`) && act(() => call(`/api/donations/${row.id}/reject`, 'PATCH'))}><X size={14} className={row.status === 'Pending' ? '' : 'opacity-40'} /></RoundBtn>}
            {approver && <RoundBtn tone="slate" label="Disable" onClick={() => row.status === 'Approved' && window.confirm(`Disable receipt ${row.receipt_number}? It will no longer count in totals.`) && act(() => call(`/api/donations/${row.id}/disable`, 'PATCH'))}><Ban size={14} className={row.status === 'Approved' ? '' : 'opacity-40'} /></RoundBtn>}
            {(founder || scope) && <RoundBtn tone="pink" label="Lay Leader" onClick={() => setLeaderRow(row)}><UserCog size={14} /></RoundBtn>}
            <MoreMenu canDelete={founder} row={row} onView={() => setViewing(row.id)} onDelete={() => window.confirm(`Delete receipt ${row.receipt_number}?`) && act(() => call(`/api/donations/${row.id}`, 'DELETE'))} />
          </>
        )} />
      {leaderRow && <LayLeaderModal row={leaderRow} onClose={() => setLeaderRow(null)} onSaved={() => { setLeaderRow(null); list.reload() }} />}
      {showFilter && <FilterModal statuses={['Pending', 'Approved', 'Rejected', 'Disabled']} title="Filter Donation" statusLabel="Donation Status:" value={filter} onClose={() => setShowFilter(false)} onApply={(v) => { setFilter(v); list.setPage(1); setShowFilter(false) }} />}
      {viewing && <Details id={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}
